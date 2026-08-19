import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * Approved (family-os-mvp-spec/docs/DATABASE.md: `checklist_items` table,
 * index `checklist_items(checklist_id,position)`). `position` and
 * `completedAt` are grounded in the approved `ChecklistItem` component's
 * props (COMPONENT_SPEC.md: "label, checked, order, onToggle").
 */
@Entity("checklist_items")
@Index(["checklistId", "position"])
export class ChecklistItem {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "checklist_id" })
  checklistId!: string;

  @Column({ type: "varchar", length: 200 })
  label!: string;

  @Column({ type: "int" })
  position!: number;

  @Column({ type: "timestamptz", nullable: true, name: "completed_at" })
  completedAt!: Date | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
