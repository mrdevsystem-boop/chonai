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
    /** AUTH V1 (2026-08-23): password reset token TTL, Redis-backed — same pattern as otpTtlSeconds. */
    passwordResetTtlSeconds: number;
  };
  /**
   * AUTH V1 (2026-08-23): brute-force protection on POST /auth/login, same
   * documented-technical-default pattern as otpRateLimit — no canonical
   * source specifies a numeric value.
   */
  loginRateLimit: {
    limit: number;
    windowSeconds: number;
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
  /**
   * SLICE_02_IMPLEMENTATION_REPORT.md: no canonical document specifies how
   * long before a calendar event its reminder should fire — this is a
   * documented technical default (not a product decision), same pattern as
   * C12 and the OTP rate-limit defaults. Configurable per environment.
   */
  calendarReminderLeadMinutes: number;
  /**
   * SLICE_03: §13 requires every cache entry to carry a TTL and requires
   * picking ONE invalidation policy and applying it consistently. Neither a
   * TTL value nor read-cache existed anywhere before Slice 03 — this is a
   * documented technical default (not a product decision), same pattern as
   * C12/OTP-rate-limit/calendarReminderLeadMinutes. Short TTL is deliberate:
   * Postgres remains the source of truth (§13), so a short window bounds
   * staleness risk while still absorbing read bursts between mutations.
   */
  cacheTtlSeconds: number;
  /**
   * SLICE_03: "add rate-limiting on mutating endpoints" (IMPLEMENTATION_PLAN.md
   * Slice 03) with no numeric value specified anywhere — a documented
   * technical default, not a product decision, same pattern as the OTP
   * rate-limit thresholds. Applied per authenticated user, across all
   * mutating (non-GET) routes on families/tasks/calendar/checklists/shopping.
   */
  mutationRateLimit: {
    limit: number;
    windowSeconds: number;
  };
  /**
   * SLICE 04 — approved product decision (user, 2026-08-19): OpenAI is the
   * LLM provider for the initial CHỌNAI MVP, accessed only from the backend
   * AI Gateway (never frontend). `baseUrl` is left overridable (not
   * hardcoded to api.openai.com) since the OpenAI SDK/Chat Completions
   * shape is also what OpenAI-compatible endpoints (e.g. DeepSeek) speak —
   * see docs/DECISIONS.md D11. Model/timeout/token/rate limits are
   * documented technical defaults (not product decisions), same pattern as
   * every other *RateLimit/*TtlSeconds config in this file — required by
   * the user's own Slice 04 rule #11 ("cost control... configurable
   * timeout/token/request limits").
   */
  ai: {
    provider: string;
    model: string;
    apiKey: string;
    baseUrl: string | null;
    timeoutMs: number;
    maxOutputTokens: number;
    rateLimit: {
      limit: number;
      windowSeconds: number;
    };
  };
  /**
   * Local Product Completion Phase (2026-08-22): `price-check` had a
   * fully-working queue/processor since Slice 06 but no producer anywhere
   * — see PriceCheckScheduler's own doc comment for the full story. No
   * canonical document specifies a check interval; this is a documented
   * technical default, same pattern as every other *Seconds config in this
   * file, deliberately short for local dev/demo responsiveness (a real
   * deployment would likely want this much longer to bound query load).
   */
  dealRadar: {
    priceCheckIntervalSeconds: number;
  };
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
    passwordResetTtlSeconds: parseInt(process.env.PASSWORD_RESET_TTL_SECONDS ?? "900", 10),
  },
  loginRateLimit: {
    limit: parseInt(process.env.LOGIN_RATE_LIMIT ?? "5", 10),
    windowSeconds: parseInt(process.env.LOGIN_RATE_WINDOW_SECONDS ?? "60", 10),
  },
  invitationExpirySeconds: parseInt(process.env.INVITATION_EXPIRY_SECONDS ?? "604800", 10),
  otpRateLimit: {
    requestLimit: parseInt(process.env.OTP_REQUEST_RATE_LIMIT ?? "3", 10),
    requestWindowSeconds: parseInt(process.env.OTP_REQUEST_RATE_WINDOW_SECONDS ?? "60", 10),
    verifyLimit: parseInt(process.env.OTP_VERIFY_RATE_LIMIT ?? "5", 10),
    verifyWindowSeconds: parseInt(process.env.OTP_VERIFY_RATE_WINDOW_SECONDS ?? "300", 10),
  },
  // Local Product Completion Phase (2026-08-22): corrected default — this
  // previously listed the API's own port (3000) instead of Web's real dev
  // port. Admin = 3001 (apps/admin/package.json), Web = 3002
  // (apps/web/package.json, fixed this same phase — it had no pinned port
  // before and would have collided with this very API on 3000).
  corsOrigins: (process.env.CORS_ORIGINS ?? "http://localhost:3001,http://localhost:3002").split(",").map((s) => s.trim()),
  calendarReminderLeadMinutes: parseInt(process.env.CALENDAR_REMINDER_LEAD_MINUTES ?? "30", 10),
  cacheTtlSeconds: parseInt(process.env.CACHE_TTL_SECONDS ?? "30", 10),
  mutationRateLimit: {
    limit: parseInt(process.env.MUTATION_RATE_LIMIT ?? "60", 10),
    windowSeconds: parseInt(process.env.MUTATION_RATE_WINDOW_SECONDS ?? "60", 10),
  },
  ai: {
    provider: process.env.LLM_PROVIDER ?? "openai",
    model: process.env.LLM_MODEL ?? "gpt-4o-mini",
    apiKey: process.env.OPENAI_API_KEY ?? "",
    baseUrl: process.env.OPENAI_BASE_URL || null,
    timeoutMs: parseInt(process.env.AI_TIMEOUT_MS ?? "30000", 10),
    maxOutputTokens: parseInt(process.env.AI_MAX_OUTPUT_TOKENS ?? "1000", 10),
    rateLimit: {
      limit: parseInt(process.env.AI_RATE_LIMIT ?? "20", 10),
      windowSeconds: parseInt(process.env.AI_RATE_WINDOW_SECONDS ?? "3600", 10),
    },
  },
  dealRadar: {
    priceCheckIntervalSeconds: parseInt(process.env.PRICE_CHECK_INTERVAL_SECONDS ?? "60", 10),
  },
});
