import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AppConfig } from "../config/configuration";
import { AdminUser } from "../database/entities/admin-user.entity";
import { User } from "../database/entities/user.entity";
import { Family } from "../database/entities/family.entity";
import { FamilyMember } from "../database/entities/family-member.entity";
import { Task } from "../database/entities/task.entity";
import { CalendarEvent } from "../database/entities/calendar-event.entity";
import { EventMember } from "../database/entities/event-member.entity";
import { Checklist } from "../database/entities/checklist.entity";
import { ChecklistItem } from "../database/entities/checklist-item.entity";
import { ShoppingList } from "../database/entities/shopping-list.entity";
import { ShoppingItem } from "../database/entities/shopping-item.entity";
import { AuditLog } from "../database/entities/audit-log.entity";
import { AiAction } from "../database/entities/ai-action.entity";
import { Notification } from "../database/entities/notification.entity";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { AdminAuthController } from "./admin-auth.controller";
import { AdminAuthService } from "./admin-auth.service";
import { AdminController } from "./admin.controller";
import { AdminService } from "./admin.service";
import { AdminAuthGuard } from "./guards/admin-auth.guard";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AdminUser,
      User,
      Family,
      FamilyMember,
      Task,
      CalendarEvent,
      EventMember,
      Checklist,
      ChecklistItem,
      ShoppingList,
      ShoppingItem,
      AuditLog,
      AiAction,
      Notification,
    ]),
    AuditModule,
    AuthModule, // Feature: admin-user-password-reset — reuses AuthService.forgotPassword unmodified (no circular dep: AuthModule imports nothing from AdminModule).
    JwtModule.registerAsync({
      useFactory: (config: ConfigService<AppConfig, true>) => ({
        secret: config.get("auth", { infer: true }).jwtSecret,
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AdminAuthController, AdminController],
  providers: [AdminAuthService, AdminService, AdminAuthGuard],
})
export class AdminModule {}
