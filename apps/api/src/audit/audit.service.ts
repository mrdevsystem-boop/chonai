import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AuditLog } from "../database/entities/audit-log.entity";

export interface AuditEntry {
  actorUserId: string | null;
  actorType: "USER" | "ADMIN" | "SYSTEM";
  action: string;
  resourceType: string;
  resourceId?: string | null;
  familyId?: string | null;
  requestId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  /** Never put passwords, OTPs, tokens, or API keys in here — §35. */
  metadata?: Record<string, unknown> | null;
}

/**
 * Append-only writer for audit_logs (C17). No update/delete method exists
 * anywhere in this service on purpose — the table is append-oriented.
 */
@Injectable()
export class AuditService {
  constructor(@InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>) {}

  async record(entry: AuditEntry): Promise<void> {
    await this.logs.save(
      this.logs.create({
        actorUserId: entry.actorUserId,
        actorType: entry.actorType,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId ?? null,
        familyId: entry.familyId ?? null,
        requestId: entry.requestId,
        ipAddress: entry.ipAddress ?? null,
        userAgent: entry.userAgent ?? null,
        metadata: entry.metadata ?? null,
      })
    );
  }
}
