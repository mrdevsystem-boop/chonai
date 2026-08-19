import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { TypeOrmModule } from "@nestjs/typeorm";
import { CalendarEvent } from "../database/entities/calendar-event.entity";
import { EventMember } from "../database/entities/event-member.entity";
import { FamilyMember } from "../database/entities/family-member.entity";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { CalendarController } from "./calendar.controller";
import { CalendarService } from "./calendar.service";
import { RemindersProcessor } from "./queue/reminders.processor";
import { REMINDERS_QUEUE } from "./queue/reminders.constants";

@Module({
  imports: [
    TypeOrmModule.forFeature([CalendarEvent, EventMember, FamilyMember]),
    BullModule.registerQueue({ name: REMINDERS_QUEUE }),
    AuthModule,
    NotificationsModule,
  ],
  controllers: [CalendarController],
  providers: [CalendarService, RemindersProcessor],
  exports: [CalendarService],
})
export class CalendarModule {}
