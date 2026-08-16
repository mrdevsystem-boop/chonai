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
import { AuditModule } from "../audit/audit.module";
import { AdminAuthController } from "./admin-auth.controller";
import { AdminAuthService } from "./admin-auth.service";
import { AdminController } from "./admin.controller";
import { AdminService } from "./admin.service";
import { AdminAuthGuard } from "./guards/admin-auth.guard";

@Module({
  imports: [
    TypeOrmModule.forFeature([AdminUser, User, Family, FamilyMember, Task]),
    AuditModule,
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
