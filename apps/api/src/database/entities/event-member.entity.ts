import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * Approved table (`event_members`, family-os-mvp-spec/docs/DATABASE.md) —
 * event attendees, backing the approved `MemberPicker`/`EventRow.attendees`
 * component props. Mirrors `family_members`' join-table shape.
 */
@Entity("event_members")
@Index(["eventId", "userId"], { unique: true })
export class EventMember {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Index()
  @Column({ type: "uuid", name: "event_id" })
  eventId!: string;

  @Column({ type: "uuid", name: "user_id" })
  userId!: string;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
