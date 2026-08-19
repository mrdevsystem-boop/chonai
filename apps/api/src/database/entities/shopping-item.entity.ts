import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

/**
 * Approved (family-os-mvp-spec/docs/DATABASE.md: `shopping_items` table,
 * `Shopping` enum: NEEDED, IN_CART, PURCHASED, CANCELLED). `name`/`quantity`
 * are grounded in the approved `ShoppingItem` component's props
 * (COMPONENT_SPEC.md: "name, quantity, status, onToggle").
 *
 * B3 (IMPLEMENTATION_PLAN.md §8): CANCELLED must be a valid, storable status
 * — no UI/filter behavior for it is invented here or anywhere in this
 * slice's frontend beyond what the canonical design specifies (none does).
 */
export enum ShoppingItemStatus {
  NEEDED = "NEEDED",
  IN_CART = "IN_CART",
  PURCHASED = "PURCHASED",
  CANCELLED = "CANCELLED",
}

@Entity("shopping_items")
@Index(["shoppingListId", "status"])
export class ShoppingItem {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "shopping_list_id" })
  shoppingListId!: string;

  @Column({ type: "varchar", length: 200 })
  name!: string;

  @Column({ type: "varchar", length: 50, nullable: true })
  quantity!: string | null;

  @Column({ type: "enum", enum: ShoppingItemStatus, default: ShoppingItemStatus.NEEDED })
  status!: ShoppingItemStatus;

  @Column({ type: "uuid", name: "created_by" })
  createdBy!: string;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;
}
