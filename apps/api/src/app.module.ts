import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BullModule } from "@nestjs/bullmq";
import configuration, { AppConfig } from "./config/configuration";
import { RedisModule } from "./redis/redis.module";
import { CommonModule } from "./common/common.module";
import { RequestIdMiddleware } from "./common/middleware/request-id.middleware";
import { User } from "./database/entities/user.entity";
import { Family } from "./database/entities/family.entity";
import { FamilyMember } from "./database/entities/family-member.entity";
import { FamilyInvitation } from "./database/entities/family-invitation.entity";
import { Task } from "./database/entities/task.entity";
import { Notification } from "./database/entities/notification.entity";
import { AuditLog } from "./database/entities/audit-log.entity";
import { AdminUser } from "./database/entities/admin-user.entity";
import { CalendarEvent } from "./database/entities/calendar-event.entity";
import { EventMember } from "./database/entities/event-member.entity";
import { Checklist } from "./database/entities/checklist.entity";
import { ChecklistItem } from "./database/entities/checklist-item.entity";
import { ShoppingList } from "./database/entities/shopping-list.entity";
import { ShoppingItem } from "./database/entities/shopping-item.entity";
import { AiConversation } from "./database/entities/ai-conversation.entity";
import { AiMessage } from "./database/entities/ai-message.entity";
import { AiAction } from "./database/entities/ai-action.entity";
import { AiToolCall } from "./database/entities/ai-tool-call.entity";
import { Product } from "./database/entities/product.entity";
import { Merchant } from "./database/entities/merchant.entity";
import { ProductMerchantPrice } from "./database/entities/product-merchant-price.entity";
import { PriceHistoryPoint } from "./database/entities/price-history-point.entity";
import { DealWatchlistItem } from "./database/entities/deal-watchlist-item.entity";
import { PriceAlert } from "./database/entities/price-alert.entity";
import { UserSubscription } from "./database/entities/user-subscription.entity";
import { BusinessLead } from "./database/entities/business-lead.entity";
import { BusinessSolution } from "./database/entities/business-solution.entity";
import { UserPreference } from "./database/entities/user-preference.entity";
import { AiMemoryEntry } from "./database/entities/ai-memory-entry.entity";
import { AiSearchKeyword } from "./database/entities/ai-search-keyword.entity";
import { DiscoveredProductCache } from "./database/entities/discovered-product-cache.entity";
import { ProductSearchQuery } from "./database/entities/product-search-query.entity";
import { TrendingKeywordCandidate } from "./database/entities/trending-keyword-candidate.entity";
import { HotProduct } from "./database/entities/hot-product.entity";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { FamiliesModule } from "./families/families.module";
import { TasksModule } from "./tasks/tasks.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { AdminModule } from "./admin/admin.module";
import { AuditModule } from "./audit/audit.module";
import { CalendarModule } from "./calendar/calendar.module";
import { ChecklistsModule } from "./checklists/checklists.module";
import { ShoppingModule } from "./shopping/shopping.module";
import { ShoppingCatalogModule } from "./shopping-catalog/shopping-catalog.module";
import { DealRadarModule } from "./deal-radar/deal-radar.module";
import { BusinessModule } from "./business/business.module";
import { AiMemoryModule } from "./ai-memory/ai-memory.module";
import { AiModule } from "./ai/ai.module";
import { ObservabilityModule } from "./observability/observability.module";
import { ProductDiscoveryModule } from "./product-discovery/product-discovery.module";
import { HotProductsModule } from "./hot-products/hot-products.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    TypeOrmModule.forRootAsync({
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const db = config.get("database", { infer: true });
        return {
          type: "postgres" as const,
          host: db.host,
          port: db.port,
          username: db.user,
          password: db.password,
          database: db.name,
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
            AiSearchKeyword,
            DiscoveredProductCache,
            ProductSearchQuery,
            TrendingKeywordCandidate,
            HotProduct,
          ],
          synchronize: false, // schema changes only via versioned migrations (§12)
          autoLoadEntities: false,
        };
      },
      inject: [ConfigService],
    }),
    BullModule.forRootAsync({
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const redis = config.get("redis", { infer: true });
        return { connection: { host: redis.host, port: redis.port } };
      },
      inject: [ConfigService],
    }),
    RedisModule,
    CommonModule,
    ObservabilityModule,
    AuditModule,
    AuthModule,
    UsersModule,
    FamiliesModule,
    TasksModule,
    NotificationsModule,
    AdminModule,
    CalendarModule,
    ChecklistsModule,
    ShoppingModule,
    ShoppingCatalogModule,
    DealRadarModule,
    BusinessModule,
    AiMemoryModule,
    AiModule,
    ProductDiscoveryModule,
    HotProductsModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes("*");
  }
}
