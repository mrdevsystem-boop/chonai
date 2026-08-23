import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Product } from "../database/entities/product.entity";
import { DealWatchlistItem } from "../database/entities/deal-watchlist-item.entity";
import { PriceHistoryPoint } from "../database/entities/price-history-point.entity";
import { PriceAlert } from "../database/entities/price-alert.entity";
import { UserSubscription } from "../database/entities/user-subscription.entity";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { DealRadarController } from "./deal-radar.controller";
import { DealRadarService } from "./deal-radar.service";
import { PriceCheckProcessor } from "./queue/price-check.processor";
import { PriceCheckScheduler } from "./queue/price-check.scheduler";
import { PRICE_CHECK_QUEUE } from "./queue/price-check.constants";

@Module({
  imports: [
    TypeOrmModule.forFeature([Product, DealWatchlistItem, PriceHistoryPoint, PriceAlert, UserSubscription]),
    BullModule.registerQueue({ name: PRICE_CHECK_QUEUE }),
    AuthModule,
    NotificationsModule,
  ],
  controllers: [DealRadarController],
  providers: [DealRadarService, PriceCheckProcessor, PriceCheckScheduler],
  exports: [DealRadarService],
})
export class DealRadarModule {}
