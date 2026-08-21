import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from "typeorm";

/** CHONAI_API_DB_CONTRACT.md §1 — PROPOSED shape. */
@Entity("merchants")
export class Merchant {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 120 })
  name!: string;

  @Column({ type: "text", nullable: true, name: "logo_url" })
  logoUrl!: string | null;

  /** Affiliate-network tracking reference — mechanism SOURCE NOT PROVIDED, field only. */
  @Column({ type: "text", nullable: true, name: "affiliate_ref" })
  affiliateRef!: string | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
