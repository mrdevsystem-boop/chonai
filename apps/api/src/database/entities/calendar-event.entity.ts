import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

/**
 * Approved (family-os-mvp-spec/docs/DATABASE.md: `calendar_events` table,
 * index `calendar_events(family_id,start_at)`). Column set beyond the table
 * name and that one index is not specified there — grounded instead in the
 * approved `EventRow` component's props (COMPONENT_SPEC.md: "title, startAt,
 * endAt, attendees"), per Appendix F ("minor implementation details not
 * specified here that don't change product behavior").
 */
@Entity("calendar_events")
@Index(["familyId", "startAt"])
export class CalendarEvent {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "family_id" })
  familyId!: string;

  @Column({ type: "varchar", length: 200 })
  title!: string;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  @Column({ type: "timestamptz", name: "start_at" })
  startAt!: Date;

  @Column({ type: "timestamptz", nullable: true, name: "end_at" })
  endAt!: Date | null;

  @Column({ type: "uuid", name: "created_by" })
  createdBy!: string;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;
}
