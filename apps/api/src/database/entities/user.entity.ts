import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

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

  @Column({ type: "timestamptz", nullable: true, name: "deleted_at" })
  deletedAt!: Date | null;
}
