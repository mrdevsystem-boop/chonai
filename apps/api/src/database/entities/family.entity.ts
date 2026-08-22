import { Column, CreateDateColumn, DeleteDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity("families")
export class Family {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 120 })
  name!: string;

  @Column({ type: "uuid", name: "owner_id" })
  ownerId!: string;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;

  /**
   * Slice 09 hardening fix: this was a plain `@Column`, so TypeORM never
   * recognized it as the soft-delete column — `FamiliesService.delete`'s
   * `.softDelete(familyId)` call threw `MissingDeleteDateColumnError` on
   * every invocation (a genuine, previously-uncaught bug: `DELETE
   * /families/:familyId`, the OWNER-only C13 route, had never been
   * exercised end-to-end by any test before the Slice 09 RBAC matrix
   * suite found it live). `@DeleteDateColumn` also makes TypeORM's normal
   * `find()`/`findOne()` calls correctly exclude soft-deleted rows by
   * default — the feature's actual intent, not just the crash fix.
   */
  @DeleteDateColumn({ type: "timestamptz", name: "deleted_at" })
  deletedAt!: Date | null;
}
