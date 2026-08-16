import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { FamilyRoleGuard } from "./guards/family-role.guard";
import { RequireFamilyRole } from "./decorators/require-family-role.decorator";
import { FamilyRole } from "../database/entities/family-member.entity";
import { FamiliesService } from "./families.service";
import { CreateFamilyDto } from "./dto/create-family.dto";
import { UpdateFamilyDto } from "./dto/update-family.dto";
import { InviteMemberDto } from "./dto/invite-member.dto";
import { UpdateMemberDto } from "./dto/update-member.dto";

/** Approved endpoints — family-os-mvp-spec/docs/API.md §Family, extended by C13 (DELETE /families/:familyId). */
@Controller("families")
@UseGuards(JwtAuthGuard)
export class FamiliesController {
  constructor(private readonly families: FamiliesService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.families.listForUser(user.userId);
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateFamilyDto) {
    return this.families.create(user.userId, dto.name);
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
  update(@Param("familyId") familyId: string, @Body() dto: UpdateFamilyDto) {
    return this.families.update(familyId, dto.name!);
  }

  /** Owner-only delete, 2-step confirmation happens client-side — C13. */
  @Delete(":familyId")
  @UseGuards(FamilyRoleGuard)
  @RequireFamilyRole(FamilyRole.OWNER)
  async remove(@Param("familyId") familyId: string) {
    await this.families.delete(familyId);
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
  invite(@Param("familyId") familyId: string, @CurrentUser() user: AuthenticatedUser, @Body() dto: InviteMemberDto) {
    return this.families.invite(familyId, user.userId, dto.phone);
  }

  /** OWNER or ADMIN only at the route level; fine-grained target-role checks live in the service (C7/C14). */
  @Patch(":familyId/members/:memberId")
  @UseGuards(FamilyRoleGuard)
  @RequireFamilyRole(FamilyRole.OWNER, FamilyRole.ADMIN)
  updateMember(@Param("familyId") familyId: string, @Param("memberId") memberId: string, @Body() dto: UpdateMemberDto, @Req() req: Request) {
    return this.families.updateMemberRole(familyId, req.familyMembership!.role, memberId, dto.role!);
  }

  @Delete(":familyId/members/:memberId")
  @UseGuards(FamilyRoleGuard)
  @RequireFamilyRole(FamilyRole.OWNER, FamilyRole.ADMIN)
  async removeMember(@Param("familyId") familyId: string, @Param("memberId") memberId: string, @Req() req: Request) {
    await this.families.removeMember(familyId, req.familyMembership!.role, memberId);
    return { removed: true };
  }
}
