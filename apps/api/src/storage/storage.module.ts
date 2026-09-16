import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppConfig } from "../config/configuration";
import { StorageController } from "./storage.controller";
import { LocalDiskStorageProvider } from "./local-disk-storage.provider";
import { STORAGE_PROVIDER } from "./storage.port";

/**
 * Feature: avatar-upload (ARCHITECTURE.md §D1, §C "Owner directive").
 * Config-switched via `useFactory` (STORAGE_DRIVER, default "local") rather
 * than a hardcoded `useClass` — an explicit, disclosed departure from the
 * existing `LeadRoutingPort`/`PriceIngestionPort` precedents, neither of
 * which is actually config-driven (both bind a single hardcoded
 * implementation since neither has ever had a second real implementation
 * to switch to). This feature's Owner directive genuinely requires a
 * runtime driver switch, so the module-wiring line itself must read
 * ConfigService rather than literal-bind a class.
 *
 * Only "local" has an implementation this round — "s3" is a documented
 * seam (ARCHITECTURE.md §N), not built. `StorageController` (the local
 * file-serving route) is registered unconditionally, independent of the
 * active driver, so previously-uploaded local avatars keep resolving even
 * after a future switch to `STORAGE_DRIVER=s3`.
 */
@Module({
  controllers: [StorageController],
  providers: [
    {
      provide: STORAGE_PROVIDER,
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const { driver } = config.get("storage", { infer: true });
        if (driver === "local") return new LocalDiskStorageProvider(config);
        throw new Error(`Unsupported STORAGE_DRIVER "${driver}" — only "local" is implemented this round`);
      },
      inject: [ConfigService],
    },
  ],
  exports: [STORAGE_PROVIDER],
})
export class StorageModule {}
