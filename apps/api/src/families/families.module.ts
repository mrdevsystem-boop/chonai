import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Family } from "../database/entities/family.entity";
import { FamilyMember } from "../database/entities/family-member.entity";
import { FamilyInvitation } from "../database/entities/family-invitation.entity";
import { User } from "../database/entities/user.entity";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { FamiliesController } from "./families.controller";
import { FamiliesService } from "./families.service";
import { FamilyRoleGuard } from "./guards/family-role.guard";

@Module({
  imports: [TypeOrmModule.forFeature([Family, FamilyMember, FamilyInvitation, User]), AuthModule, NotificationsModule],
  controllers: [FamiliesController],
  providers: [FamiliesService, FamilyRoleGuard],
  exports: [FamiliesService],
})
export class FamiliesModule {}
