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

/**
 * Masked display form for a pending-invitation list row (BA §9's own
 * example, accept-invitation IMPLEMENTATION_PLAN.md W2-8): keep the first
 * character of the local part, mask the rest of the local part with `***`,
 * keep the domain unchanged — `"tuan@gmail.com"` -> `"t***@gmail.com"`.
 * Mirrors `maskPhone`'s (phone.util.ts) "partial, not full" masking
 * philosophy. Cosmetic only (ARCHITECTURE.md Revision 4 §F: "cosmetic, not a
 * security requirement") — never relied on for access control.
 */
export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 0) return email;
  const local = email.slice(0, at);
  const domain = email.slice(at);
  return `${local[0]}***${domain}`;
}
