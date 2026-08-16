import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";
import { randomInt } from "crypto";
import { REDIS_CLIENT } from "../redis/redis.module";
import { AppConfig } from "../config/configuration";

/**
 * Ephemeral OTP state in Redis — an approved use (IMPLEMENTATION_PLAN.md §13).
 * Key convention: `auth:otp:<phone>` (domain:entity:id, per §13's rule that a
 * consistent convention must be adopted and documented in code). Every key
 * carries a TTL — no exceptions.
 */
@Injectable()
export class OtpService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: ConfigService<AppConfig, true>
  ) {}

  private key(phone: string): string {
    return `auth:otp:${phone}`;
  }

  async generateAndStore(phone: string): Promise<string> {
    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const ttl = this.config.get("auth", { infer: true }).otpTtlSeconds;
    await this.redis.set(this.key(phone), code, "EX", ttl);
    return code;
  }

  async verify(phone: string, code: string): Promise<boolean> {
    const stored = await this.redis.get(this.key(phone));
    if (!stored || stored !== code) {
      return false;
    }
    await this.redis.del(this.key(phone));
    return true;
  }
}
