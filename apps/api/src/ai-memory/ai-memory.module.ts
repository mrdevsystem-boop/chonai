import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { UserPreference } from "../database/entities/user-preference.entity";
import { AiMemoryEntry } from "../database/entities/ai-memory-entry.entity";
import { AuthModule } from "../auth/auth.module";
import { AiMemoryController } from "./ai-memory.controller";
import { MemoryService } from "./memory.service";
import { PreferencesService } from "./preferences.service";

/**
 * Exports `MemoryService` so `AiModule` can inject it for the memory-
 * extraction step in `AiService.sendMessage` (Owner Decision 1) — same
 * cross-module dependency shape as `AiModule` already has on
 * `ShoppingCatalogModule`/`BusinessModule`.
 */
@Module({
  imports: [TypeOrmModule.forFeature([UserPreference, AiMemoryEntry]), AuthModule],
  controllers: [AiMemoryController],
  providers: [MemoryService, PreferencesService],
  exports: [MemoryService],
})
export class AiMemoryModule {}
