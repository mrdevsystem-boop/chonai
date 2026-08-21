import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

/**
 * CHONAI_API_DB_CONTRACT.md §1 (SHOPPING) — PROPOSED shape, buildable now
 * behind the PriceIngestionPort stub boundary (Slice 06 Decision 1/2).
 * Distinct from the legacy family-os-mvp-spec `product_offers` name, which
 * Slice 06 explicitly does not use (Decision 2).
 */
@Entity("products")
@Index(["category"])
@Index(["dealScore"])
@Index(["aiScore"])
export class Product {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 200 })
  name!: string;

  @Column({ type: "varchar", length: 120, nullable: true })
  brand!: string | null;

  @Column({ type: "varchar", length: 80, nullable: true })
  category!: string | null;

  @Column({ type: "text", nullable: true, name: "image_url" })
  imageUrl!: string | null;

  @Column({ type: "smallint", nullable: true, name: "ai_score" })
  aiScore!: number | null;

  @Column({ type: "smallint", nullable: true, name: "deal_score" })
  dealScore!: number | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;
}
