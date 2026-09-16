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
import { InvitationsController } from "./invitations.controller";
import { InvitationsService } from "./invitations.service";
import { FamilyRoleGuard } from "./guards/family-role.guard";

/**
 * accept-invitation feature (IMPLEMENTATION_PLAN.md W2-7, Plan decision):
 * `InvitationsController`/`InvitationsService` live in this existing module
 * rather than a new top-level `InvitationsModule` — same domain concern,
 * same 4 entities already registered here, no separate
 * `TypeOrmModule.forFeature` needed. Isolation from the frozen
 * `families.service.spec.ts` is already achieved by `InvitationsService`
 * being a separate class from `FamiliesService`, not by module boundaries.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Family, FamilyMember, FamilyInvitation, User]), AuthModule, NotificationsModule],
  controllers: [FamiliesController, InvitationsController],
  providers: [FamiliesService, InvitationsService, FamilyRoleGuard],
  exports: [FamiliesService],
})
export class FamiliesModule {}
