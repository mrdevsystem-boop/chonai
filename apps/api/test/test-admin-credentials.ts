import { config } from "dotenv";

/**
 * Test-infrastructure fix (Tester regression pass, 2026-09-16): the e2e
 * suites used to hardcode `password: "chonai-dev-password"` for
 * `admin@chonai.dev` logins. That is only ever correct when
 * ADMIN_BOOTSTRAP_PASSWORD is unset — this local dev `.env` sets it to a
 * real, different value (see apps/api/src/database/seed.ts, which only
 * falls back to the literal "chonai-dev-password" when the env var is
 * absent). Hardcoding the fallback made every admin-login-dependent e2e
 * test fail against a properly configured environment.
 *
 * `config()` here follows the same pattern already used by
 * src/database/data-source.ts (dotenv loading apps/api/.env via cwd, no
 * explicit path) so this resolves the same way that script and the app
 * itself do. dotenv never overwrites a variable already present in
 * process.env, so this is a no-op once Nest's own ConfigModule.forRoot()
 * has already loaded it.
 */
config();

/** admin@chonai.dev's real password — see seed.ts's `adminPasswordHash`. */
export const ADMIN_BOOTSTRAP_PASSWORD = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? "chonai-dev-password";

/** viewer@chonai.dev / support@chonai.dev's password — see seed.ts's `demoPasswordHash`. */
export const ADMIN_DEMO_PASSWORD = process.env.ADMIN_DEMO_PASSWORD ?? "chonai-dev-password";
