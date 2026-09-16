/**
 * Canonical phone representation — SLICE_01_SECURITY_FOLLOWUP_REPORT.md P1-1.
 *
 * No canonical phone-normalization rule is specified anywhere in the
 * canonical documents (family-os-mvp-spec/docs/API.md and DATABASE.md do not
 * mention phone formatting at all). This is therefore documented here as an
 * **implementation decision**, not a product decision, per the same pattern
 * already used for C12 and the OTP rate-limit defaults — grounded in the
 * only evidence that exists in this repo:
 *   - `docs/CHONAI_CODING_PACK/01_DESIGN/Mobile.dc.html` displays phone
 *     numbers in the OTP screen consistently as `+84 90 xxx xx88` — a `+`
 *     followed by the country code, i.e. an E.164-shaped value.
 *   - The Slice 01 seed data (`apps/api/src/database/seed.ts`) and every
 *     phone number already stored in `users.phone` in this machine's local
 *     dev database use the same shape: `+84900000001` (leading `+`, digits
 *     only, no spaces/dashes).
 *
 * Rule: strip everything except digits and a leading `+`, then normalize to
 * `+<digits>` — i.e. `+84 900 000 001`, `84900000001`, and `+84-900-000-001`
 * all normalize to the same value, `+84900000001`. This does not invent a
 * new *accepted input* format at the API boundary (the DTO regex still
 * accepts input with or without a leading `+`) — it only guarantees that
 * whatever is accepted collapses to one canonical identity before it is
 * ever used as a Redis key or a `users.phone` lookup/creation value.
 */
export function normalizePhone(raw: string): string {
  const digits = raw.trim().replace(/[^\d]/g, "");
  return `+${digits}`;
}

/**
 * Masked display form for a pending-invitation list row, mirroring the
 * existing `invitedPhoneLastFour` audit-log convention
 * (FamiliesService.invite: `metadata: { invitedPhoneLastFour: phone.slice(-4) }`)
 * — last four digits visible, everything else masked. Cosmetic only
 * (ARCHITECTURE.md Revision 4 §F, accept-invitation feature) — never relied
 * on for access control.
 */
export function maskPhone(phone: string): string {
  return `***${phone.slice(-4)}`;
}
