import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ShoppingList } from "../database/entities/shopping-list.entity";
import { ShoppingItem, ShoppingItemStatus } from "../database/entities/shopping-item.entity";
import { FamilyMember } from "../database/entities/family-member.entity";
import { AuditService } from "../audit/audit.service";
import { CacheService } from "../common/cache.service";
import { RequestContext } from "../common/request-context";
import { CreateShoppingListDto } from "./dto/create-shopping-list.dto";
import { CreateShoppingItemDto } from "./dto/create-shopping-item.dto";
import { UpdateShoppingItemDto } from "./dto/update-shopping-item.dto";

@Injectable()
export class ShoppingService {
  constructor(
    @InjectRepository(ShoppingList) private readonly lists: Repository<ShoppingList>,
    @InjectRepository(ShoppingItem) private readonly items: Repository<ShoppingItem>,
    @InjectRepository(FamilyMember) private readonly familyMembers: Repository<FamilyMember>,
    private readonly audit: AuditService,
    private readonly cache: CacheService
  ) {}

  private async assertMembership(familyId: string, userId: string): Promise<void> {
    const membership = await this.familyMembers.findOne({ where: { familyId, userId } });
    if (!membership) throw new ForbiddenException("Not a member of this family");
  }

  private async getListOrThrow(id: string): Promise<ShoppingList> {
    const list = await this.lists.findOne({ where: { id } });
    if (!list) throw new NotFoundException("Shopping list not found");
    return list;
  }

  private async getItemWithListOrThrow(itemId: string): Promise<{ item: ShoppingItem; list: ShoppingList }> {
    const item = await this.items.findOne({ where: { id: itemId } });
    if (!item) throw new NotFoundException("Shopping item not found");
    const list = await this.getListOrThrow(item.shoppingListId);
    return { item, list };
  }

  private listKey(familyId: string): string {
    return `shopping:list:${familyId}`;
  }
  private detailKey(id: string): string {
    return `shopping:detail:${id}`;
  }

  private async recordMutation(action: string, list: ShoppingList, ctx: RequestContext, metadata?: Record<string, unknown>): Promise<void> {
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action,
      resourceType: "shopping_list",
      resourceId: list.id,
      familyId: list.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: metadata ?? null,
    });
  }

  async listLists(userId: string, familyId: string): Promise<ShoppingList[]> {
    await this.assertMembership(familyId, userId);
    return this.cache.getOrSet(this.listKey(familyId), () => this.lists.find({ where: { familyId }, order: { createdAt: "DESC" } }));
  }

  async createList(userId: string, dto: CreateShoppingListDto, ctx: RequestContext): Promise<ShoppingList> {
    await this.assertMembership(dto.familyId, userId);
    const list = await this.lists.save(this.lists.create({ familyId: dto.familyId, name: dto.name, createdBy: userId }));
    await this.cache.invalidate(this.listKey(dto.familyId));
    await this.recordMutation("SHOPPING_LIST_CREATE", list, ctx);
    return list;
  }

  async getListById(userId: string, id: string): Promise<ShoppingList & { items: ShoppingItem[] }> {
    return this.cache.getOrSet(this.detailKey(id), async () => {
      const list = await this.getListOrThrow(id);
      await this.assertMembership(list.familyId, userId);
      const items = await this.items.find({ where: { shoppingListId: id }, order: { createdAt: "ASC" } });
      return { ...list, items };
    });
  }

  async addItem(userId: string, listId: string, dto: CreateShoppingItemDto, ctx: RequestContext): Promise<ShoppingItem> {
    const list = await this.getListOrThrow(listId);
    await this.assertMembership(list.familyId, userId);
    const item = await this.items.save(
      this.items.create({ shoppingListId: listId, name: dto.name, quantity: dto.quantity ?? null, createdBy: userId })
    );
    await this.cache.invalidate(this.detailKey(listId));
    await this.recordMutation("SHOPPING_ITEM_ADD", list, ctx, { itemId: item.id, name: item.name });
    return item;
  }

  async updateItem(userId: string, itemId: string, dto: UpdateShoppingItemDto, ctx: RequestContext): Promise<ShoppingItem> {
    const { item, list } = await this.getItemWithListOrThrow(itemId);
    await this.assertMembership(list.familyId, userId);
    if (dto.name !== undefined) item.name = dto.name;
    if (dto.quantity !== undefined) item.quantity = dto.quantity;
    if (dto.status !== undefined) item.status = dto.status;
    const saved = await this.items.save(item);
    await this.cache.invalidate(this.detailKey(list.id));
    await this.recordMutation("SHOPPING_ITEM_UPDATE", list, ctx, { itemId, status: saved.status });
    return saved;
  }

  async deleteItem(userId: string, itemId: string, ctx: RequestContext): Promise<void> {
    const { item, list } = await this.getItemWithListOrThrow(itemId);
    await this.assertMembership(list.familyId, userId);
    await this.items.delete(item.id);
    await this.cache.invalidate(this.detailKey(list.id));
    await this.recordMutation("SHOPPING_ITEM_DELETE", list, ctx, { itemId });
  }

  /** ShoppingItem states (COMPONENT_SPEC.md): needed, in-cart, purchased, disabled. "Complete" marks it PURCHASED. */
  async completeItem(userId: string, itemId: string, ctx: RequestContext): Promise<ShoppingItem> {
    const { item, list } = await this.getItemWithListOrThrow(itemId);
    await this.assertMembership(list.familyId, userId);
    item.status = ShoppingItemStatus.PURCHASED;
    const saved = await this.items.save(item);
    await this.cache.invalidate(this.detailKey(list.id));
    await this.recordMutation("SHOPPING_ITEM_COMPLETE", list, ctx, { itemId });
    return saved;
  }
}
