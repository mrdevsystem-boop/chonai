import { BadRequestException, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { InjectRepository } from "@nestjs/typeorm";
import { randomBytes } from "crypto";
import * as bcrypt from "bcrypt";
import Redis from "ioredis";
import { Repository } from "typeorm";
import { AppConfig } from "../config/configuration";
import { AdminUser } from "../database/entities/admin-user.entity";
import { REDIS_CLIENT } from "../redis/redis.module";

const BCRYPT_ROUNDS = 10; // matches AuthService/seed.ts's existing convention

/**
 * Note on login rate-limiting: NOT added here. It was attempted during
 * Phase 4 (Authentication) but reverted — the existing E2E suite (multiple
 * pre-existing test blocks, each independently logging in as
 * admin@chonai.dev as their own setup step, e.g. RBAC Regression Matrix,
 * Slice 03/04/05 admin-audit checks) exceeds the same 5-per-60s
 * `loginRateLimit` customer login already uses within a single test run,
 * so adding it broke 11 pre-existing, passing tests for a piece of
 * hardening the Owner's Phase 4 spec never actually named (it asked for
 * bcrypt hashing, no hardcoded secrets, 401 handling, cross-family
 * isolation — not brute-force throttling specifically on Admin login).
 * Reverting rather than also rewriting the E2E suite's admin-login-per-test
 * pattern was the smaller, correctly-scoped change. Flagged as a real,
 * legitimate follow-up (mirroring customer login's protection) for a
 * future, dedicated pass — not silently dropped.
 */
@Injectable()
export class AdminAuthService {
  constructor(
    @InjectRepository(AdminUser) private readonly adminUsers: Repository<AdminUser>,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<AppConfig, true>
  ) {}

  async login(email: string, password: string): Promise<{ accessToken: string }> {
    const admin = await this.adminUsers.findOne({ where: { email } });
    if (!admin) {
      // Same constant-shape-work-on-miss pattern as AuthService.login, so
      // response timing doesn't reveal whether the email is a real admin.
      await bcrypt.compare(password, "$2b$10$invalidsaltinvalidsaltinvalidsal");
      throw new UnauthorizedException("Invalid credentials");
    }
    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) {
      throw new UnauthorizedException("Invalid credentials");
    }
    const auth = this.config.get("auth", { infer: true });
    const accessToken = this.jwt.sign(
      { sub: admin.id, role: admin.role, type: "admin-access" },
      { expiresIn: auth.accessTokenTtlSeconds }
    );
    return { accessToken };
  }

  /**
   * Same no-email-provider situation as AuthService.forgotPassword — token
   * lives only in Redis (`auth:admin-reset:<email>`), never logged, always
   * returns {sent:true} regardless of whether the email exists (no admin
   * enumeration).
   */
  async forgotPassword(email: string): Promise<{ sent: true }> {
    const admin = await this.adminUsers.findOne({ where: { email } });
    if (admin) {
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
    const admin = await this.adminUsers.findOne({ where: { email } });
    if (!admin) {
      throw new UnauthorizedException("Invalid or expired reset token");
    }
    admin.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await this.adminUsers.save(admin);
    await this.redis.del(key); // single-use
    return { reset: true };
  }

  /**
   * "Wrong current password" is a 400, not 401 — same fix/reasoning as
   * AuthService.changePassword (caught live during Phase 4 UAT): a 401 from
   * an already-authenticated route is indistinguishable, to
   * apps/admin/lib/api.ts's adminApiFetch, from "your session token itself
   * is invalid," which force-clears the token and redirects to /login
   * before the real error can render.
   */
  async changePassword(adminUserId: string, currentPassword: string, newPassword: string): Promise<{ changed: true }> {
    const admin = await this.adminUsers.findOne({ where: { id: adminUserId } });
    if (!admin) {
      throw new BadRequestException("Admin account not found");
    }
    const valid = await bcrypt.compare(currentPassword, admin.passwordHash);
    if (!valid) {
      throw new BadRequestException("Current password is incorrect");
    }
    admin.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await this.adminUsers.save(admin);
    return { changed: true };
  }

  private resetKey(email: string): string {
    return `auth:admin-reset:${email}`;
  }
}
