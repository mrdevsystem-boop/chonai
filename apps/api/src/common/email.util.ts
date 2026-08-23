/**
 * Canonical email representation — AUTH V1 (2026-08-23), same discipline as
 * `phone.util.ts`'s `normalizePhone`: trim + lowercase before it is ever
 * used as a `users.email` lookup/creation value or a Redis key, so
 * `User@Example.com ` and `user@example.com` are always treated as the same
 * identity.
 */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}
