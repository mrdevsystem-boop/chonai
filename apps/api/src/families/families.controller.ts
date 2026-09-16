import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { FamilyRoleGuard } from "./guards/family-role.guard";
import { RequireFamilyRole } from "./decorators/require-family-role.decorator";
import { FamilyRole } from "../database/entities/family-member.entity";
import { MutationRateLimitGuard } from "../common/guards/mutation-rate-limit.guard";
import { RequestContext } from "../common/request-context";
import { FamiliesService } from "./families.service";
import { InvitationsService } from "./invitations.service";
import { CreateFamilyDto } from "./dto/create-family.dto";
import { UpdateFamilyDto } from "./dto/update-family.dto";
import { InviteMemberDto } from "./dto/invite-member.dto";
import { UpdateMemberDto } from "./dto/update-member.dto";

/** Approved endpoints — family-os-mvp-spec/docs/API.md §Family, extended by C13 (DELETE /families/:familyId). */
@Controller("families")
@UseGuards(JwtAuthGuard, MutationRateLimitGuard)
export class FamiliesController {
  constructor(
    private readonly families: FamiliesService,
    private readonly invitations: InvitationsService
  ) {}

  private ctx(user: AuthenticatedUser, req: Request): RequestContext {
    return { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.families.listForUser(user.userId);
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateFamilyDto, @Req() req: Request) {
    return this.families.create(user.userId, dto.name, this.ctx(user, req));
  }

  @Get(":familyId")
  @UseGuards(FamilyRoleGuard)
  get(@Param("familyId") familyId: string) {
    return this.families.getById(familyId);
  }

  /** Owner-only edit — C13. */
  @Patch(":familyId")
  @UseGuards(FamilyRoleGuard)
  @RequireFamilyRole(FamilyRole.OWNER)
  update(@Param("familyId") familyId: string, @Body() dto: UpdateFamilyDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.families.update(familyId, dto.name!, this.ctx(user, req));
  }

  /** Owner-only delete, 2-step confirmation happens client-side — C13. */
  @Delete(":familyId")
  @UseGuards(FamilyRoleGuard)
  @RequireFamilyRole(FamilyRole.OWNER)
  async remove(@Param("familyId") familyId: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    await this.families.delete(familyId, this.ctx(user, req));
    return { deleted: true };
  }

  @Get(":familyId/members")
  @UseGuards(FamilyRoleGuard)
  listMembers(@Param("familyId") familyId: string) {
    return this.families.listMembers(familyId);
  }

  /** OWNER or ADMIN only — C7/C10. */
  @Post(":familyId/invitations")
  @UseGuards(FamilyRoleGuard)
  @RequireFamilyRole(FamilyRole.OWNER, FamilyRole.ADMIN)
  invite(@Param("familyId") familyId: string, @CurrentUser() user: AuthenticatedUser, @Body() dto: InviteMemberDto, @Req() req: Request) {
    return this.families.invite(familyId, user.userId, dto.phone, this.ctx(user, req), dto.email);
  }

  /**
   * OWNER or ADMIN only — accept-invitation feature (ARCHITECTURE.md
   * Revision 4 §E), pending-invitations list (BA §9): reuses the exact same
   * guard/decorator pair as the sibling `invite()` route immediately above,
   * no new guard combination introduced.
   */
  @Get(":familyId/invitations")
  @UseGuards(FamilyRoleGuard)
  @RequireFamilyRole(FamilyRole.OWNER, FamilyRole.ADMIN)
  listPendingInvitations(@Param("familyId") familyId: string) {
    return this.invitations.listPendingForFamily(familyId);
  }

  /** OWNER or ADMIN only at the route level; fine-grained target-role checks live in the service (C7/C14). */
  @Patch(":familyId/members/:memberId")
  @UseGuards(FamilyRoleGuard)
  @RequireFamilyRole(FamilyRole.OWNER, FamilyRole.ADMIN)
  updateMember(
    @Param("familyId") familyId: string,
    @Param("memberId") memberId: string,
    @Body() dto: UpdateMemberDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request
  ) {
    return this.families.updateMemberRole(familyId, req.familyMembership!.role, memberId, dto.role!, this.ctx(user, req));
  }

  @Delete(":familyId/members/:memberId")
  @UseGuards(FamilyRoleGuard)
  @RequireFamilyRole(FamilyRole.OWNER, FamilyRole.ADMIN)
  async removeMember(
    @Param("familyId") familyId: string,
    @Param("memberId") memberId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request
  ) {
    await this.families.removeMember(familyId, req.familyMembership!.role, memberId, this.ctx(user, req));
    return { removed: true };
  }
}
