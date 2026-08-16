import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { User } from "../database/entities/user.entity";
import { Family } from "../database/entities/family.entity";
import { FamilyMember } from "../database/entities/family-member.entity";
import { Task } from "../database/entities/task.entity";
import { AuditService } from "../audit/audit.service";

export interface AdminRequestContext {
  adminUserId: string;
  requestId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Read-only for MVP (C16) — no update/delete method exists here for User or
 * Family on purpose. Every read below writes a `*_VIEW` audit_logs row
 * (C17), per FINAL_AI_CODING_HANDOFF.md §32: "since Users/Families admin
 * views are read-only, most admin audit entries will be *_VIEW actions."
 */
@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Family) private readonly families: Repository<Family>,
    @InjectRepository(FamilyMember) private readonly members: Repository<FamilyMember>,
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
    private readonly audit: AuditService
  ) {}

  async dashboardSummary(ctx: AdminRequestContext) {
    const [userCount, familyCount, taskCount] = await Promise.all([
      this.users.count(),
      this.families.count(),
      this.tasks.count(),
    ]);
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_DASHBOARD_VIEW",
      resourceType: "dashboard",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return { userCount, familyCount, taskCount };
  }

  async listUsers(ctx: AdminRequestContext): Promise<User[]> {
    const users = await this.users.find({ order: { createdAt: "DESC" } });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_USERS_LIST_VIEW",
      resourceType: "user",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return users;
  }

  async getUser(ctx: AdminRequestContext, id: string): Promise<User> {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException("User not found");
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_USER_VIEW",
      resourceType: "user",
      resourceId: id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return user;
  }

  async listFamilies(ctx: AdminRequestContext): Promise<Family[]> {
    const families = await this.families.find({ order: { createdAt: "DESC" } });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_FAMILIES_LIST_VIEW",
      resourceType: "family",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return families;
  }

  async getFamily(ctx: AdminRequestContext, id: string): Promise<Family & { members: FamilyMember[] }> {
    const family = await this.families.findOne({ where: { id } });
    if (!family) throw new NotFoundException("Family not found");
    const members = await this.members.find({ where: { familyId: id } });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_FAMILY_VIEW",
      resourceType: "family",
      resourceId: id,
      familyId: id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return { ...family, members };
  }
}
