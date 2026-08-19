import { Global, Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuditLog } from "../database/entities/audit-log.entity";
import { AuditService } from "./audit.service";

/**
 * Global (Slice 03) — every mutating module (families/tasks/calendar/
 * checklists/shopping) now injects AuditService directly, not just Admin.
 * Marking this @Global() avoids re-importing AuditModule into all five
 * feature modules individually, mirroring RedisModule's existing pattern.
 */
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([AuditLog])],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
