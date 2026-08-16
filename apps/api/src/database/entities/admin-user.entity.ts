import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

/**
 * Admin platform RBAC — C15 (approved). Deliberately separate from
 * FamilyRole (C7) — the two role systems are unrelated and must never be
 * conflated or derived from one another (AI_CODING_QUICKSTART.md §4).
 */
export enum AdminRole {
  PLATFORM_VIEWER = "PLATFORM_VIEWER",
  PLATFORM_SUPPORT = "PLATFORM_SUPPORT",
  PLATFORM_ADMIN = "PLATFORM_ADMIN",
}

@Entity("admin_users")
export class AdminUser {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Index({ unique: true })
  @Column({ type: "varchar", length: 160 })
  email!: string;

  @Column({ type: "varchar", length: 120, name: "display_name" })
  displayName!: string;

  @Column({ type: "varchar", length: 255, name: "password_hash" })
  passwordHash!: string;

  @Column({ type: "enum", enum: AdminRole })
  role!: AdminRole;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;
}
