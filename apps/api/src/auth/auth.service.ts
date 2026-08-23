import { ConflictException, Inject, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { randomBytes, randomUUID } from "crypto";
import * as bcrypt from "bcrypt";
import Redis from "ioredis";
import { DataSource, EntityManager, Repository } from "typeorm";
import { AppConfig } from "../config/configuration";
import { REDIS_CLIENT } from "../redis/redis.module";
import { User } from "../database/entities/user.entity";
import { Family } from "../database/entities/family.entity";
import { FamilyMember, FamilyRole } from "../database/entities/family-member.entity";
import { OtpService } from "./otp.service";
import { RateLimitService } from "../common/rate-limit.service";
import { TooManyRequestsException } from "../common/exceptions/too-many-requests.exception";

/** Onboarding (Owner decision, 2026-08-23): every brand-new user gets one, so AI/Family-scoped features work immediately after register — see AuthService.createUserWithDefaultFamily. */
const DEFAULT_FAMILY_NAME = "Gia đình của tôi";

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

/** Never includes passwordHash — the one shape every auth endpoint returns for a user. */
export type PublicUser = Omit<User, "passwordHash">;

const BCRYPT_ROUNDS = 10; // matches AdminAuthService/seed.ts's existing convention

function toPublicUser(user: User): PublicUser {
  const copy: Partial<User> = { ...user };
  delete copy.passwordHash;
  return copy as PublicUser;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly otp: OtpService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly rateLimit: RateLimitService
  ) {}

  /**
   * Onboarding (Owner decision, 2026-08-23): a brand-new user must be able
   * to use Family/AI-scoped features immediately — the existing
   * FamiliesService.create() is deliberately NOT reused here because it
   * requires an authenticated request context that doesn't exist yet
   * mid-registration; this mirrors its exact same two inserts instead.
   * Wrapped in one DB transaction so a User row is never left orphaned
   * without its Family — Owner Decision requirement: "no orphan state if
   * Family creation fails." Callers only invoke this on a genuinely new
   * user (guarded by their own existing-row checks), so a retried/duplicate
   * register or OTP-verify call never reaches this a second time for the
   * same identity.
   */
  private async createUserWithDefaultFamily(userData: Partial<User>): Promise<User> {
    return this.dataSource.transaction(async (manager: EntityManager) => {
      const user = await manager.save(User, manager.create(User, userData));
      const family = await manager.save(Family, manager.create(Family, { name: DEFAULT_FAMILY_NAME, ownerId: user.id }));
      await manager.save(FamilyMember, manager.create(FamilyMember, { familyId: family.id, userId: user.id, role: FamilyRole.OWNER }));
      return user;
    });
  }

  async requestOtp(phone: string): Promise<{ sent: true }> {
    const limits = this.config.get("otpRateLimit", { infer: true });
    const result = await this.rateLimit.checkAndIncrement(
      `auth:otp-rate:request:${phone}`,
      limits.requestLimit,
      limits.requestWindowSeconds
    );
    if (!result.allowed) {
      throw new TooManyRequestsException(result.retryAfterSeconds);
    }

    // No SMS gateway is configured in Slice 01 (not specified by any
    // canonical source — see IMPLEMENTATION_PLAN.md §J: FCM/APNs/SMS
    // credentials are a pre-Slice-01 prerequisite not yet supplied). The
    // generated code is written ONLY to Redis (OtpService, key
    // `auth:otp:<phone>`, TTL-bound) and is never logged anywhere — §35 is
    // unqualified ("never log ... OTPs ... anywhere"), so this deliberately
    // has no dev-mode exception. A developer who needs to see a code during
    // manual local testing can read it directly from Redis themselves
    // (`redis-cli GET auth:otp:<phone>`) — that is the operator inspecting
    // the application's own datastore, not the application logging a
    // secret. Automated tests do the same via the Redis client — see
    // test/app.e2e-spec.ts.
    await this.otp.generateAndStore(phone);
    return { sent: true };
  }

  async verifyOtp(phone: string, code: string): Promise<TokenPair & { userId: string }> {
    const limits = this.config.get("otpRateLimit", { infer: true });
    const result = await this.rateLimit.checkAndIncrement(
      `auth:otp-rate:verify:${phone}`,
      limits.verifyLimit,
      limits.verifyWindowSeconds
    );
    if (!result.allowed) {
      throw new TooManyRequestsException(result.retryAfterSeconds);
    }

    const ok = await this.otp.verify(phone, code);
    if (!ok) {
      throw new UnauthorizedException("Invalid or expired OTP");
    }
    let user = await this.users.findOne({ where: { phone } });
    if (!user) {
      user = await this.createUserWithDefaultFamily({ phone });
    }
    const tokens = await this.issueTokenPair(user.id, user.phone);
    return { ...tokens, userId: user.id };
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    const key = this.refreshKey(refreshToken);
    const userId = await this.redis.get(key);
    if (!userId) {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }
    await this.redis.del(key); // rotate: old refresh token is single-use
    return this.issueTokenPair(user.id, user.phone);
  }

  async logout(refreshToken: string): Promise<{ loggedOut: true }> {
    await this.redis.del(this.refreshKey(refreshToken));
    return { loggedOut: true };
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException("User not found");
    }
    return toPublicUser(user);
  }

  /**
   * AUTH V1 (Owner decision, 2026-08-23): email+password registration.
   * Creates a normal customer/user row only — this module never touches
   * `admin_users`, so public registration can never create an Admin
   * account (C15's separate RBAC system is untouched by design, not by an
   * extra guard here).
   */
  async register(email: string, password: string): Promise<TokenPair & { userId: string }> {
    const existing = await this.users.findOne({ where: { email } });
    if (existing) {
      throw new ConflictException("An account with this email already exists");
    }
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await this.createUserWithDefaultFamily({ email, passwordHash });
    const tokens = await this.issueTokenPair(user.id, user.phone);
    return { ...tokens, userId: user.id };
  }

  /**
   * Login rate-limited per-email (brute-force protection, existing
   * RateLimitService/Redis infrastructure — no new service introduced).
   * Both "no such email" and "wrong password" return the identical generic
   * error, so a caller cannot use this endpoint to enumerate registered
   * emails.
   */
  async login(email: string, password: string): Promise<TokenPair & { userId: string }> {
    const limits = this.config.get("loginRateLimit", { infer: true });
    const result = await this.rateLimit.checkAndIncrement(`auth:login-rate:${email}`, limits.limit, limits.windowSeconds);
    if (!result.allowed) {
      throw new TooManyRequestsException(result.retryAfterSeconds);
    }

    const user = await this.users.findOne({ where: { email } });
    if (!user || !user.passwordHash) {
      // Constant-shape work even when there is no row/hash to compare
      // against, so response timing doesn't itself reveal whether the
      // email is registered.
      await bcrypt.compare(password, "$2b$10$invalidsaltinvalidsaltinvalidsal");
      throw new UnauthorizedException("Invalid credentials");
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException("Invalid credentials");
    }
    const tokens = await this.issueTokenPair(user.id, user.phone);
    return { ...tokens, userId: user.id };
  }

  /**
   * No email provider is configured in this project (same situation as
   * `requestOtp`'s "no SMS gateway" — see that method's doc comment). The
   * reset token is written ONLY to Redis (`auth:reset:<email>`, TTL-bound,
   * single-use) and is never logged or returned by this endpoint — a
   * developer testing this locally reads it the same way they already read
   * an OTP code: `redis-cli GET auth:reset:<email>`. Always returns `{sent:
   * true}` whether or not the email is registered, so this endpoint cannot
   * be used to enumerate accounts either.
   */
  async forgotPassword(email: string): Promise<{ sent: true }> {
    const user = await this.users.findOne({ where: { email } });
    if (user) {
      const token = randomBytes(32).toString("hex");
      const ttl = this.config.get("auth", { infer: true }).passwordResetTtlSeconds;
      await this.redis.set(this.resetKey(email), token, "EX", ttl);
    }
    return { sent: true };
  }

  async resetPassword(email: string, token: string, newPassword: string): Promise<{ reset: true }> {
    const key = this.resetKey(email);
    const stored = await this.redis.get(key);
    if (!stored || stored !== token) {
      throw new UnauthorizedException("Invalid or expired reset token");
    }
    const user = await this.users.findOne({ where: { email } });
    if (!user) {
      throw new UnauthorizedException("Invalid or expired reset token");
    }
    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await this.users.save(user);
    await this.redis.del(key); // single-use
    return { reset: true };
  }

  private resetKey(email: string): string {
    return `auth:reset:${email}`;
  }

  private async issueTokenPair(userId: string, phone: string | null): Promise<TokenPair> {
    const auth = this.config.get("auth", { infer: true });
    const accessToken = this.jwt.sign(
      { sub: userId, phone, type: "access" },
      { expiresIn: auth.accessTokenTtlSeconds }
    );
    const refreshToken = randomUUID();
    await this.redis.set(this.refreshKey(refreshToken), userId, "EX", auth.refreshTokenTtlSeconds);
    return { accessToken, refreshToken };
  }

  private refreshKey(token: string): string {
    return `auth:refresh:${token}`;
  }
}
