import { Inject, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import Redis from "ioredis";
import { Repository } from "typeorm";
import { AppConfig } from "../config/configuration";
import { REDIS_CLIENT } from "../redis/redis.module";
import { User } from "../database/entities/user.entity";
import { OtpService } from "./otp.service";
import { RateLimitService } from "../common/rate-limit.service";
import { TooManyRequestsException } from "../common/exceptions/too-many-requests.exception";

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly otp: OtpService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly rateLimit: RateLimitService
  ) {}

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
      user = await this.users.save(this.users.create({ phone }));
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

  async me(userId: string): Promise<User> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException("User not found");
    }
    return user;
  }

  private async issueTokenPair(userId: string, phone: string): Promise<TokenPair> {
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
