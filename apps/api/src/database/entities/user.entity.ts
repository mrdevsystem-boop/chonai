import { Column, CreateDateColumn, DeleteDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity("users")
export class User {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Index({ unique: true })
  @Column({ type: "varchar", length: 32 })
  phone!: string;

  @Column({ type: "varchar", length: 120, nullable: true, name: "display_name" })
  displayName!: string | null;

  @Column({ type: "text", nullable: true })
  avatar!: string | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;

  /**
   * Slice 09 hardening fix: same bug/fix as `Family.deletedAt` — a plain
   * `@Column` never registers as TypeORM's soft-delete column. Currently
   * unused (no user-deletion feature exists in this MVP), fixed here
   * defensively for consistency and correctness rather than left latent.
   */
  @DeleteDateColumn({ type: "timestamptz", name: "deleted_at" })
  deletedAt!: Date | null;
}
