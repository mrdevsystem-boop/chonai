import { BadRequestException, ConflictException, Injectable, NotFoundException, NotImplementedException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { QueryFailedError, Repository } from "typeorm";
import { Product } from "../database/entities/product.entity";
import { DealWatchlistItem, DealWatchlistStatus } from "../database/entities/deal-watchlist-item.entity";
import { PriceHistoryPoint } from "../database/entities/price-history-point.entity";
import { PriceAlert } from "../database/entities/price-alert.entity";
import { UserSubscription, SubscriptionPlan } from "../database/entities/user-subscription.entity";
import { AuditService } from "../audit/audit.service";
import { CacheService } from "../common/cache.service";
import { RequestContext } from "../common/request-context";
import { CreateWatchlistItemDto } from "./dto/create-watchlist-item.dto";
import { UpdateWatchlistItemDto } from "./dto/update-watchlist-item.dto";
import { CreatePriceAlertDto } from "./dto/create-price-alert.dto";
import { UpdatePriceAlertDto } from "./dto/update-price-alert.dto";

const RANGE_DAYS: Record<string, number> = { "30d": 30, "90d": 90, "6m": 182, "1y": 365 };
const FREE_WATCHLIST_LIMIT = 50;
const POSTGRES_UNIQUE_VIOLATION = "23505";

/**
 * CHONAI_API_DB_CONTRACT.md §2 (DEAL RADAR) — approved CRUD/read surface,
 * seeded/mock data only (Owner Decision 1). Watchlist/alerts/subscription
 * are all owner-only: every read/write is scoped to the acting user's own
 * `userId`, never another user's — same own-user pattern as
 * `PATCH /users/me` (Slice 05), enforced structurally (userId always comes
 * from the JWT, never a body/query param).
 */
@Injectable()
export class DealRadarService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(DealWatchlistItem) private readonly watchlist: Repository<DealWatchlistItem>,
    @InjectRepository(PriceHistoryPoint) private readonly priceHistory: Repository<PriceHistoryPoint>,
    @InjectRepository(PriceAlert) private readonly alerts: Repository<PriceAlert>,
    @InjectRepository(UserSubscription) private readonly subscriptions: Repository<UserSubscription>,
    private readonly audit: AuditService,
    private readonly cache: CacheService
  ) {}

  private watchlistKey(userId: string): string {
    return `deal-radar:watchlist:${userId}`;
  }
  private historyKey(productId: string, range: string): string {
    return `deal-radar:price-history:${productId}:${range}`;
  }

  private async assertProductExists(productId: string): Promise<void> {
    const exists = await this.products.exist({ where: { id: productId } });
    if (!exists) throw new NotFoundException("Product not found");
  }

  private async getOwnWatchlistItem(userId: string, id: string): Promise<DealWatchlistItem> {
    const item = await this.watchlist.findOne({ where: { id } });
    if (!item || item.userId !== userId) throw new NotFoundException("Watchlist item not found");
    return item;
  }

  private async getOwnAlert(userId: string, id: string): Promise<PriceAlert> {
    const alert = await this.alerts.findOne({ where: { id } });
    if (!alert || alert.userId !== userId) throw new NotFoundException("Price alert not found");
    return alert;
  }

  async listWatchlist(userId: string, status?: DealWatchlistStatus): Promise<{ items: DealWatchlistItem[] }> {
    const items = await this.cache.getOrSet(this.watchlistKey(userId), () =>
      this.watchlist.find({ where: { userId }, order: { createdAt: "DESC" } })
    );
    return { items: status ? items.filter((i) => i.status === status) : items };
  }

  async addToWatchlist(userId: string, dto: CreateWatchlistItemDto, ctx: RequestContext): Promise<DealWatchlistItem> {
    await this.assertProductExists(dto.productId);
    let item: DealWatchlistItem;
    try {
      item = await this.watchlist.save(
        this.watchlist.create({
          userId,
          productId: dto.productId,
          targetPrice: dto.targetPrice !== undefined ? String(dto.targetPrice) : null,
          targetTolerance: dto.tolerance !== undefined ? String(dto.tolerance) : null,
        })
      );
    } catch (err) {
      if (err instanceof QueryFailedError && (err.driverError as { code?: string } | undefined)?.code === POSTGRES_UNIQUE_VIOLATION) {
        throw new ConflictException("Product is already on your watchlist");
      }
      throw err;
    }
    await this.cache.invalidate(this.watchlistKey(userId));
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "DEAL_WATCHLIST_ADD",
      resourceType: "deal_watchlist_item",
      resourceId: item.id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { productId: dto.productId },
    });
    return item;
  }

  async updateWatchlistItem(userId: string, id: string, dto: UpdateWatchlistItemDto, ctx: RequestContext): Promise<DealWatchlistItem> {
    const item = await this.getOwnWatchlistItem(userId, id);
    if (dto.targetPrice !== undefined) item.targetPrice = String(dto.targetPrice);
    if (dto.tolerance !== undefined) item.targetTolerance = String(dto.tolerance);
    if (dto.status !== undefined) item.status = dto.status;
    const saved = await this.watchlist.save(item);
    await this.cache.invalidate(this.watchlistKey(userId));
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "DEAL_WATCHLIST_UPDATE",
      resourceType: "deal_watchlist_item",
      resourceId: id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { fieldsChanged: Object.keys(dto) },
    });
    return saved;
  }

  async getPriceHistory(productId: string, range: string): Promise<{ points: PriceHistoryPoint[]; stats: { min: number; max: number; avg: number; current: number | null } }> {
    await this.assertProductExists(productId);
    if (!RANGE_DAYS[range]) throw new BadRequestException("range must be one of 30d, 90d, 6m, 1y");

    return this.cache.getOrSet(this.historyKey(productId, range), async () => {
      const since = new Date();
      since.setDate(since.getDate() - RANGE_DAYS[range]);
      const points = await this.priceHistory.find({
        where: { productId },
        order: { observedAt: "ASC" },
      });
      const inRange = points.filter((p) => p.observedAt >= since);
      const prices = inRange.map((p) => Number(p.price));
      const stats = prices.length
        ? { min: Math.min(...prices), max: Math.max(...prices), avg: prices.reduce((a, b) => a + b, 0) / prices.length, current: prices[prices.length - 1] }
        : { min: 0, max: 0, avg: 0, current: null };
      return { points: inRange, stats };
    });
  }

  async createPriceAlert(userId: string, dto: CreatePriceAlertDto, ctx: RequestContext): Promise<PriceAlert> {
    await this.assertProductExists(dto.productId);
    const alert = await this.alerts.save(
      this.alerts.create({
        userId,
        productId: dto.productId,
        alertType: dto.alertType,
        targetPrice: dto.targetPrice !== undefined ? String(dto.targetPrice) : null,
        channels: dto.channels,
        frequency: dto.frequency,
        quietHoursStart: dto.quietHours?.start ?? null,
        quietHoursEnd: dto.quietHours?.end ?? null,
      })
    );
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "PRICE_ALERT_CREATE",
      resourceType: "price_alert",
      resourceId: alert.id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { productId: dto.productId, alertType: dto.alertType },
    });
    return alert;
  }

  async updatePriceAlert(userId: string, id: string, dto: UpdatePriceAlertDto, ctx: RequestContext): Promise<PriceAlert> {
    const alert = await this.getOwnAlert(userId, id);
    if (dto.targetPrice !== undefined) alert.targetPrice = String(dto.targetPrice);
    if (dto.channels !== undefined) alert.channels = dto.channels;
    if (dto.frequency !== undefined) alert.frequency = dto.frequency;
    if (dto.quietHours !== undefined) {
      alert.quietHoursStart = dto.quietHours.start;
      alert.quietHoursEnd = dto.quietHours.end;
    }
    const saved = await this.alerts.save(alert);
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "PRICE_ALERT_UPDATE",
      resourceType: "price_alert",
      resourceId: id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { fieldsChanged: Object.keys(dto) },
    });
    return saved;
  }

  async deletePriceAlert(userId: string, id: string, ctx: RequestContext): Promise<void> {
    const alert = await this.getOwnAlert(userId, id);
    await this.alerts.delete(alert.id);
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "PRICE_ALERT_DELETE",
      resourceType: "price_alert",
      resourceId: id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: null,
    });
  }

  /** Lazy-created on first read — no row exists until a user first touches Deal Radar. */
  async getSubscription(userId: string): Promise<{ plan: SubscriptionPlan; watchlistLimit: number | null; used: number }> {
    let sub = await this.subscriptions.findOne({ where: { userId } });
    if (!sub) {
      sub = await this.subscriptions.save(this.subscriptions.create({ userId, plan: SubscriptionPlan.FREE, watchlistLimit: FREE_WATCHLIST_LIMIT }));
    }
    const used = await this.watchlist.count({ where: { userId } });
    return { plan: sub.plan, watchlistLimit: sub.watchlistLimit, used };
  }

  /**
   * BLOCKED (Owner Decision, IMPLEMENTATION_PLAN.md §8/§22): no payment
   * processor, price, or billing cycle is specified anywhere. This must
   * remain an explicit stub — never a real billing/payment flow.
   */
  upgradeSubscription(): never {
    throw new NotImplementedException("Deal Radar Pro upgrade is not implemented — no payment processor is configured");
  }
}
