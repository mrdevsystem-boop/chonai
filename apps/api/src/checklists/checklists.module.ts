import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Checklist } from "../database/entities/checklist.entity";
import { ChecklistItem } from "../database/entities/checklist-item.entity";
import { FamilyMember } from "../database/entities/family-member.entity";
import { AuthModule } from "../auth/auth.module";
import { ChecklistsController } from "./checklists.controller";
import { ChecklistsService } from "./checklists.service";

@Module({
  imports: [TypeOrmModule.forFeature([Checklist, ChecklistItem, FamilyMember]), AuthModule],
  controllers: [ChecklistsController],
  providers: [ChecklistsService],
  exports: [ChecklistsService],
})
export class ChecklistsModule {}
