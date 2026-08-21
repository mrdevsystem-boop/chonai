import "reflect-metadata";
import { DataSource } from "typeorm";
import { config } from "dotenv";
import { User } from "./entities/user.entity";
import { Family } from "./entities/family.entity";
import { FamilyMember } from "./entities/family-member.entity";
import { FamilyInvitation } from "./entities/family-invitation.entity";
import { Task } from "./entities/task.entity";
import { Notification } from "./entities/notification.entity";
import { AuditLog } from "./entities/audit-log.entity";
import { AdminUser } from "./entities/admin-user.entity";
import { CalendarEvent } from "./entities/calendar-event.entity";
import { EventMember } from "./entities/event-member.entity";
import { Checklist } from "./entities/checklist.entity";
import { ChecklistItem } from "./entities/checklist-item.entity";
import { ShoppingList } from "./entities/shopping-list.entity";
import { ShoppingItem } from "./entities/shopping-item.entity";
import { AiConversation } from "./entities/ai-conversation.entity";
import { AiMessage } from "./entities/ai-message.entity";
import { AiAction } from "./entities/ai-action.entity";
import { AiToolCall } from "./entities/ai-tool-call.entity";
import { Product } from "./entities/product.entity";
import { Merchant } from "./entities/merchant.entity";
import { ProductMerchantPrice } from "./entities/product-merchant-price.entity";
import { PriceHistoryPoint } from "./entities/price-history-point.entity";
import { DealWatchlistItem } from "./entities/deal-watchlist-item.entity";
import { PriceAlert } from "./entities/price-alert.entity";
import { UserSubscription } from "./entities/user-subscription.entity";
import { BusinessLead } from "./entities/business-lead.entity";
import { BusinessSolution } from "./entities/business-solution.entity";
import { UserPreference } from "./entities/user-preference.entity";
import { AiMemoryEntry } from "./entities/ai-memory-entry.entity";

config();

/**
 * Used by the TypeORM CLI (migration:generate / migration:run / migration:revert)
 * and, indirectly, by DatabaseModule at app bootstrap. Only ever pointed at the
 * local dev/test database from this repo — staging/production migrations run
 * exclusively inside CI/CD (IMPLEMENTATION_PLAN.md §12/§27), never via this CLI
 * against a remote host.
 */
export const AppDataSource = new DataSource({
  type: "postgres",
  host: process.env.DATABASE_HOST ?? "localhost",
  port: parseInt(process.env.DATABASE_PORT ?? "5432", 10),
  username: process.env.DATABASE_USER ?? "chonai_app",
  password: process.env.DATABASE_PASSWORD ?? "",
  database: process.env.DATABASE_NAME ?? "chonai_dev",
  entities: [
    User,
    Family,
    FamilyMember,
    FamilyInvitation,
    Task,
    Notification,
    AuditLog,
    AdminUser,
    CalendarEvent,
    EventMember,
    Checklist,
    ChecklistItem,
    ShoppingList,
    ShoppingItem,
    AiConversation,
    AiMessage,
    AiAction,
    AiToolCall,
    Product,
    Merchant,
    ProductMerchantPrice,
    PriceHistoryPoint,
    DealWatchlistItem,
    PriceAlert,
    UserSubscription,
    BusinessLead,
    BusinessSolution,
    UserPreference,
    AiMemoryEntry,
  ],
  migrations: [__dirname + "/migrations/*.{ts,js}"],
  synchronize: false,
  logging: false,
});
