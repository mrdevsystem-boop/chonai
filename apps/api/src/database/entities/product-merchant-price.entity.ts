import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * CHONAI_API_DB_CONTRACT.md §1 — SOURCE-DERIVED existence (multi-merchant
 * price panel), shape PROPOSED. Retention model is explicitly left
 * PROPOSED in the contract ("keep only latest row per pair; retention
 * model PROPOSED") — no UNIQUE constraint is enforced here, a technical
 * default under Appendix F delegation: rows accumulate over
 * (product,merchant) pairs and the current price is read as the latest
 * `observed_at` per pair, which also gives this table double duty as a
 * lightweight price-history source for PriceIngestionPort without
 * inventing a stricter retention policy no source document specifies.
 */
@Entity("product_merchant_prices")
@Index(["productId"])
export class ProductMerchantPrice {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "product_id" })
  productId!: string;

  @Column({ type: "uuid", name: "merchant_id" })
  merchantId!: string;

  @Column({ type: "numeric", precision: 14, scale: 2 })
  price!: string;

  @Column({ type: "text", nullable: true, name: "product_url" })
  productUrl!: string | null;

  @Column({ type: "timestamptz", name: "observed_at" })
  observedAt!: Date;
}
