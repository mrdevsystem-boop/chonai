import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Checklist } from "../database/entities/checklist.entity";
import { ChecklistItem } from "../database/entities/checklist-item.entity";
import { FamilyMember } from "../database/entities/family-member.entity";
import { AuditService } from "../audit/audit.service";
import { CacheService } from "../common/cache.service";
import { RequestContext } from "../common/request-context";
import { CreateChecklistDto } from "./dto/create-checklist.dto";
import { UpdateChecklistDto } from "./dto/update-checklist.dto";
import { CreateChecklistItemDto } from "./dto/create-checklist-item.dto";
import { UpdateChecklistItemDto } from "./dto/update-checklist-item.dto";

@Injectable()
export class ChecklistsService {
  constructor(
    @InjectRepository(Checklist) private readonly checklists: Repository<Checklist>,
    @InjectRepository(ChecklistItem) private readonly items: Repository<ChecklistItem>,
    @InjectRepository(FamilyMember) private readonly familyMembers: Repository<FamilyMember>,
    private readonly audit: AuditService,
    private readonly cache: CacheService
  ) {}

  private async assertMembership(familyId: string, userId: string): Promise<void> {
    const membership = await this.familyMembers.findOne({ where: { familyId, userId } });
    if (!membership) throw new ForbiddenException("Not a member of this family");
  }

  private async getChecklistOrThrow(id: string): Promise<Checklist> {
    const checklist = await this.checklists.findOne({ where: { id } });
    if (!checklist) throw new NotFoundException("Checklist not found");
    return checklist;
  }

  private listKey(familyId: string): string {
    return `checklists:list:${familyId}`;
  }
  private detailKey(id: string): string {
    return `checklists:detail:${id}`;
  }

  private async recordMutation(action: string, checklist: Checklist, ctx: RequestContext, metadata?: Record<string, unknown>): Promise<void> {
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action,
      resourceType: "checklist",
      resourceId: checklist.id,
      familyId: checklist.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: metadata ?? null,
    });
  }

  async list(userId: string, familyId: string): Promise<Checklist[]> {
    await this.assertMembership(familyId, userId);
    return this.cache.getOrSet(this.listKey(familyId), () => this.checklists.find({ where: { familyId }, order: { createdAt: "DESC" } }));
  }

  async create(userId: string, dto: CreateChecklistDto, ctx: RequestContext): Promise<Checklist> {
    await this.assertMembership(dto.familyId, userId);
    const checklist = await this.checklists.save(this.checklists.create({ familyId: dto.familyId, title: dto.title, createdBy: userId }));
    await this.cache.invalidate(this.listKey(dto.familyId));
    await this.recordMutation("CHECKLIST_CREATE", checklist, ctx);
    return checklist;
  }

  async getById(userId: string, id: string): Promise<Checklist & { items: ChecklistItem[] }> {
    return this.cache.getOrSet(this.detailKey(id), async () => {
      const checklist = await this.getChecklistOrThrow(id);
      await this.assertMembership(checklist.familyId, userId);
      const items = await this.items.find({ where: { checklistId: id }, order: { position: "ASC" } });
      return { ...checklist, items };
    });
  }

  async update(userId: string, id: string, dto: UpdateChecklistDto, ctx: RequestContext): Promise<Checklist> {
    const checklist = await this.getChecklistOrThrow(id);
    await this.assertMembership(checklist.familyId, userId);
    checklist.title = dto.title;
    const saved = await this.checklists.save(checklist);
    await this.cache.invalidateMany([this.detailKey(id), this.listKey(checklist.familyId)]);
    await this.recordMutation("CHECKLIST_UPDATE", saved, ctx);
    return saved;
  }

  async delete(userId: string, id: string, ctx: RequestContext): Promise<void> {
    const checklist = await this.getChecklistOrThrow(id);
    await this.assertMembership(checklist.familyId, userId);
    await this.checklists.delete(id);
    await this.cache.invalidateMany([this.detailKey(id), this.listKey(checklist.familyId)]);
    await this.recordMutation("CHECKLIST_DELETE", checklist, ctx);
  }

  async addItem(userId: string, checklistId: string, dto: CreateChecklistItemDto, ctx: RequestContext): Promise<ChecklistItem> {
    const checklist = await this.getChecklistOrThrow(checklistId);
    await this.assertMembership(checklist.familyId, userId);
    const count = await this.items.count({ where: { checklistId } });
    const item = await this.items.save(this.items.create({ checklistId, label: dto.label, position: count }));
    await this.cache.invalidate(this.detailKey(checklistId));
    await this.recordMutation("CHECKLIST_ITEM_ADD", checklist, ctx, { itemId: item.id, label: item.label });
    return item;
  }

  private async getItemOrThrow(checklistId: string, itemId: string): Promise<ChecklistItem> {
    const item = await this.items.findOne({ where: { id: itemId, checklistId } });
    if (!item) throw new NotFoundException("Checklist item not found");
    return item;
  }

  async updateItem(userId: string, checklistId: string, itemId: string, dto: UpdateChecklistItemDto, ctx: RequestContext): Promise<ChecklistItem> {
    const checklist = await this.getChecklistOrThrow(checklistId);
    await this.assertMembership(checklist.familyId, userId);
    const item = await this.getItemOrThrow(checklistId, itemId);
    if (dto.label !== undefined) item.label = dto.label;
    if (dto.position !== undefined) item.position = dto.position;
    const saved = await this.items.save(item);
    await this.cache.invalidate(this.detailKey(checklistId));
    await this.recordMutation("CHECKLIST_ITEM_UPDATE", checklist, ctx, { itemId });
    return saved;
  }

  async deleteItem(userId: string, checklistId: string, itemId: string, ctx: RequestContext): Promise<void> {
    const checklist = await this.getChecklistOrThrow(checklistId);
    await this.assertMembership(checklist.familyId, userId);
    await this.getItemOrThrow(checklistId, itemId);
    await this.items.delete(itemId);
    await this.cache.invalidate(this.detailKey(checklistId));
    await this.recordMutation("CHECKLIST_ITEM_DELETE", checklist, ctx, { itemId });
  }

  async completeItem(userId: string, checklistId: string, itemId: string, ctx: RequestContext): Promise<ChecklistItem> {
    const checklist = await this.getChecklistOrThrow(checklistId);
    await this.assertMembership(checklist.familyId, userId);
    const item = await this.getItemOrThrow(checklistId, itemId);
    item.completedAt = new Date();
    const saved = await this.items.save(item);
    await this.cache.invalidate(this.detailKey(checklistId));
    await this.recordMutation("CHECKLIST_ITEM_COMPLETE", checklist, ctx, { itemId });
    return saved;
  }
}
