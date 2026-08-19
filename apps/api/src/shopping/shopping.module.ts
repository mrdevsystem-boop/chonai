import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ShoppingList } from "../database/entities/shopping-list.entity";
import { ShoppingItem } from "../database/entities/shopping-item.entity";
import { FamilyMember } from "../database/entities/family-member.entity";
import { AuthModule } from "../auth/auth.module";
import { ShoppingController } from "./shopping.controller";
import { ShoppingService } from "./shopping.service";

@Module({
  imports: [TypeOrmModule.forFeature([ShoppingList, ShoppingItem, FamilyMember]), AuthModule],
  controllers: [ShoppingController],
  providers: [ShoppingService],
  exports: [ShoppingService],
})
export class ShoppingModule {}
