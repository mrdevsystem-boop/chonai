export interface AppConfig {
  nodeEnv: string;
  port: number;
  database: {
    host: string;
    port: number;
    name: string;
    user: string;
    password: string;
  };
  redis: {
    host: string;
    port: number;
  };
  auth: {
    jwtSecret: string;
    accessTokenTtlSeconds: number;
    refreshTokenTtlSeconds: number;
    otpTtlSeconds: number;
  };
  /**
   * C12 (OPEN_ISSUES.md): invitation-link expiry duration is an
   * intentionally unresolved product decision. This must stay
   * configuration-driven — never hardcoded in business logic or UI copy.
   */
  invitationExpirySeconds: number;
  /**
   * SLICE_01_SECURITY_HARDENING_REPORT.md: no canonical document specifies
   * an exact OTP rate-limiting product value, so these are documented
   * technical defaults (not a product decision) — see the report's
   * "Security decisions" section. Configurable per environment; never
   * asserted as an approved business rule.
   */
  otpRateLimit: {
    requestLimit: number;
    requestWindowSeconds: number;
    verifyLimit: number;
    verifyWindowSeconds: number;
  };
  /** Local-dev-only CORS allowlist — see SLICE_01_SECURITY_HARDENING_REPORT.md §3. */
  corsOrigins: string[];
}

export default (): AppConfig => ({
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: parseInt(process.env.PORT ?? "3000", 10),
  database: {
    host: process.env.DATABASE_HOST ?? "localhost",
    port: parseInt(process.env.DATABASE_PORT ?? "5432", 10),
    name: process.env.DATABASE_NAME ?? "chonai_dev",
    user: process.env.DATABASE_USER ?? "chonai_app",
    password: process.env.DATABASE_PASSWORD ?? "",
  },
  redis: {
    host: process.env.REDIS_HOST ?? "localhost",
    port: parseInt(process.env.REDIS_PORT ?? "6379", 10),
  },
  auth: {
    jwtSecret: process.env.JWT_SECRET ?? "",
    accessTokenTtlSeconds: parseInt(process.env.JWT_ACCESS_TOKEN_TTL_SECONDS ?? "900", 10),
    refreshTokenTtlSeconds: parseInt(process.env.JWT_REFRESH_TOKEN_TTL_SECONDS ?? "2592000", 10),
    otpTtlSeconds: parseInt(process.env.OTP_TTL_SECONDS ?? "300", 10),
  },
  invitationExpirySeconds: parseInt(process.env.INVITATION_EXPIRY_SECONDS ?? "604800", 10),
  otpRateLimit: {
    requestLimit: parseInt(process.env.OTP_REQUEST_RATE_LIMIT ?? "3", 10),
    requestWindowSeconds: parseInt(process.env.OTP_REQUEST_RATE_WINDOW_SECONDS ?? "60", 10),
    verifyLimit: parseInt(process.env.OTP_VERIFY_RATE_LIMIT ?? "5", 10),
    verifyWindowSeconds: parseInt(process.env.OTP_VERIFY_RATE_WINDOW_SECONDS ?? "300", 10),
  },
  corsOrigins: (process.env.CORS_ORIGINS ?? "http://localhost:3000,http://localhost:3001").split(",").map((s) => s.trim()),
});
