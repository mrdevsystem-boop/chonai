import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * CHONAI_API_DB_CONTRACT.md §3 (BUSINESS) — the 7-field LeadForm set is
 * APPROVED DECISION (IMPLEMENTATION_PLAN.md:290,574, Owner Decision 2):
 * fullName, phone, email, companyName, companySizeRange, budgetRange,
 * needs (chip-selected, stored as a comma-joined string — the approved
 * shape is a plain `text` column, not an array type). `companySizeRange`/
 * `budgetRange` are free `text`, not a CHECK-constrained enum — exact
 * option values are NOT yet authoritative (Owner Decision 3); the working
 * dropdown options live only in the frontend, documented as illustrative,
 * never promoted to a DB-level enum.
 */
export enum BusinessLeadStatus {
  NEW = "new",
  CONTACTED = "contacted",
  CLOSED = "closed",
}

@Entity("business_leads")
@Index(["userId"])
@Index(["status"])
export class BusinessLead {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "user_id" })
  userId!: string;

  @Column({ type: "text", name: "full_name" })
  fullName!: string;

  @Column({ type: "text" })
  phone!: string;

  @Column({ type: "text" })
  email!: string;

  @Column({ type: "text", nullable: true, name: "company_name" })
  companyName!: string | null;

  @Column({ type: "text", nullable: true, name: "company_size_range" })
  companySizeRange!: string | null;

  @Column({ type: "text", nullable: true, name: "budget_range" })
  budgetRange!: string | null;

  @Column({ type: "text" })
  needs!: string;

  @Column({ type: "timestamptz", name: "consent_at" })
  consentAt!: Date;

  @Index({ unique: true })
  @Column({ type: "text", name: "request_code" })
  requestCode!: string;

  @Column({ type: "enum", enum: BusinessLeadStatus, default: BusinessLeadStatus.NEW })
  status!: BusinessLeadStatus;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
