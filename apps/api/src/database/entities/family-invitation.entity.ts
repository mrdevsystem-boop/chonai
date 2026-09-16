import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * Status enum values are an internal implementation detail (Appendix F —
 * "minor implementation details not specified here that don't change
 * product behavior"), not a product decision. C10 only specifies the
 * fields (invitationId, familyId, invitedBy, expiration, status, usedAt).
 */
export enum InvitationStatus {
  PENDING = "PENDING",
  ACCEPTED = "ACCEPTED",
  EXPIRED = "EXPIRED",
  REVOKED = "REVOKED",
  DECLINED = "DECLINED",
}

@Entity("family_invitations")
export class FamilyInvitation {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Index()
  @Column({ type: "uuid", name: "family_id" })
  familyId!: string;

  @Column({ type: "uuid", name: "invited_by" })
  invitedBy!: string;

  @Column({ type: "varchar", length: 32, nullable: true })
  phone!: string | null;

  /**
   * P0 (ARCHITECTURE.md Revision 4 §D2): new, nullable, usable — an
   * invitation may now target an email instead of a phone. DB-level
   * `CHECK (phone IS NOT NULL OR email IS NOT NULL)` enforces at-least-one-of
   * (see the accompanying migration); this column being nullable alone does
   * not permit both to be absent.
   */
  @Column({ type: "varchar", length: 160, nullable: true })
  email!: string | null;

  @Index({ unique: true })
  @Column({ type: "varchar", length: 64 })
  token!: string;

  @Column({ type: "enum", enum: InvitationStatus, default: InvitationStatus.PENDING })
  status!: InvitationStatus;

  /**
   * C12 (OPEN_ISSUES.md): computed as created_at + config's
   * INVITATION_EXPIRY_SECONDS at creation time. The duration itself is
   * never a hardcoded business value — see AppConfig.invitationExpirySeconds.
   */
  @Column({ type: "timestamptz", name: "expires_at" })
  expiresAt!: Date;

  @Column({ type: "timestamptz", nullable: true, name: "used_at" })
  usedAt!: Date | null;

  /**
   * Idempotency aid for the accept/decline classification engine
   * (ARCHITECTURE.md Revision 4 §D3): set on any accept/decline transition,
   * never on a lazy EXPIRED flip. Internal only — never exposed in any API
   * response shape (§F).
   */
  @Column({ type: "uuid", nullable: true, name: "resolved_by_user_id" })
  resolvedByUserId!: string | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
