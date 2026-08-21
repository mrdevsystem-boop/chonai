import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Product } from "../database/entities/product.entity";
import { Merchant } from "../database/entities/merchant.entity";
import { ProductMerchantPrice } from "../database/entities/product-merchant-price.entity";
import { AuthModule } from "../auth/auth.module";
import { ShoppingCatalogController } from "./shopping-catalog.controller";
import { ShoppingCatalogService } from "./shopping-catalog.service";
import { PRICE_INGESTION_PORT } from "./price-ingestion.port";
import { SeededPriceIngestionPort } from "./seeded-price-ingestion.provider";

@Module({
  imports: [TypeOrmModule.forFeature([Product, Merchant, ProductMerchantPrice]), AuthModule],
  controllers: [ShoppingCatalogController],
  providers: [ShoppingCatalogService, { provide: PRICE_INGESTION_PORT, useClass: SeededPriceIngestionPort }],
  exports: [ShoppingCatalogService],
})
export class ShoppingCatalogModule {}
