import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

/**
 * CHONAI_API_DB_CONTRACT.md §3 — seeded/demo catalog only (Owner Decision
 * 5). `aiFitScore`/`rating`/`trustedByCount` are static seeded values —
 * never computed. No real catalog-maintenance process exists.
 */
export enum BusinessSolutionCategory {
  ACCOUNTING = "accounting",
  EINVOICE = "einvoice",
  DIGITAL_SIGNATURE = "digital_signature",
  HR = "hr",
  OTHER = "other",
}

@Entity("business_solutions")
@Index(["category"])
export class BusinessSolution {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "text" })
  name!: string;

  @Column({ type: "text", nullable: true })
  vendor!: string | null;

  @Column({ type: "enum", enum: BusinessSolutionCategory })
  category!: BusinessSolutionCategory;

  @Column({ type: "numeric", precision: 14, scale: 2, nullable: true, name: "price_from" })
  priceFrom!: string | null;

  @Column({ type: "text", nullable: true, name: "price_unit" })
  priceUnit!: string | null;

  @Column({ type: "smallint", nullable: true, name: "ai_fit_score" })
  aiFitScore!: number | null;

  @Column({ type: "int", nullable: true, name: "trusted_by_count" })
  trustedByCount!: number | null;

  @Column({ type: "numeric", precision: 2, scale: 1, nullable: true })
  rating!: string | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;
}
