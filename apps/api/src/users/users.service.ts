import { Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { ConfigService } from "@nestjs/config";
import { Repository } from "typeorm";
import { fromBuffer as fileTypeFromBuffer } from "file-type";
import { User } from "../database/entities/user.entity";
import { AuditService } from "../audit/audit.service";
import { RequestContext } from "../common/request-context";
import { toPublicUser, type PublicUser } from "../auth/auth.service";
import { AppConfig } from "../config/configuration";
import { AvatarInvalidTypeException } from "../common/exceptions/avatar-invalid-type.exception";
import { StorageWriteFailedException } from "../common/exceptions/storage-write-failed.exception";
import { STORAGE_PROVIDER, StorageProvider } from "../storage/storage.port";
import { StorageWriteError } from "../storage/local-disk-storage.provider";
import { UpdateMeDto } from "./dto/update-me.dto";

/**
 * C3 (APPROVED): PATCH /users/me, fields limited to displayName/avatar only.
 * No other user field (phone, role, etc.) is ever editable here.
 *
 * `uploadAvatar`/`removeAvatar` (feature: avatar-upload,
 * docs/features/avatar-upload/ARCHITECTURE.md §D2/§I) depend only on the
 * `StorageProvider` interface — never `fs`, never a local-disk-specific
 * API — satisfying the feature's NFR acceptance criterion (the seam where
 * a future S3StorageProvider plugs in without any change here).
 */

/**
 * Security fix (2026-09-14): `updateMe` previously returned the raw `User`
 * entity, leaking `passwordHash` in the `PATCH /users/me` response body.
 * Uses `AuthService.toPublicUser`/`PublicUser` (the codebase's one shared
 * exclusion pattern for this column) rather than a local duplicate.
 */

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly audit: AuditService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly config: ConfigService<AppConfig, true>
  ) {}

  async updateMe(userId: string, dto: UpdateMeDto, ctx: RequestContext): Promise<PublicUser> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException("User not found");

    if (dto.displayName !== undefined) user.displayName = dto.displayName;
    if (dto.avatar !== undefined) user.avatar = dto.avatar === "" ? null : dto.avatar;

    const saved = await this.users.save(user);
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "USER_PROFILE_UPDATE",
      resourceType: "user",
      resourceId: userId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { fieldsChanged: Object.keys(dto) },
    });
    return toPublicUser(saved);
  }

  /**
   * ARCHITECTURE.md §I ordering, exactly: (1) authoritative magic-byte
   * check against the actual buffer — never the client's declared
   * Content-Type/extension (UC-AVATARUPLOAD-03 AC1: must reject a spoofed
   * header); (2) `storage.upload()` BEFORE touching the DB, so a storage
   * failure never touches `user.avatar` or deletes the previous file
   * (UC-AVATARUPLOAD-04 AC1/AC2); (3) save + audit; (4) only now,
   * best-effort delete of the previous file if-and-only-if it was one this
   * system stored (`extractKey` returns non-null) — never for a legacy
   * free-text URL (UC-AVATARUPLOAD-06 AC3).
   */
  async uploadAvatar(userId: string, buffer: Buffer, ctx: RequestContext): Promise<{ avatar: string }> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException("User not found");

    const { allowedMimeTypes } = this.config.get("storage", { infer: true }).avatar;
    const detected = await fileTypeFromBuffer(buffer);
    if (!detected || !allowedMimeTypes.includes(detected.mime)) {
      throw new AvatarInvalidTypeException();
    }

    const previousAvatar = user.avatar;

    let stored;
    try {
      stored = await this.storage.upload(buffer, detected.mime);
    } catch (err) {
      if (err instanceof StorageWriteError) {
        this.logger.error(`Avatar upload storage write failed for user ${userId}: ${err.message}`);
        throw new StorageWriteFailedException();
      }
      throw err;
    }

    user.avatar = stored.url;
    await this.users.save(user);
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "USER_PROFILE_UPDATE",
      resourceType: "user",
      resourceId: userId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { fieldsChanged: ["avatar"] },
    });

    await this.bestEffortDeleteIfOwned(previousAvatar, userId);

    return { avatar: stored.url };
  }

  /** ARCHITECTURE.md §I, `removeAvatar` — identical shape to the tail of `uploadAvatar`. */
  async removeAvatar(userId: string, ctx: RequestContext): Promise<{ avatar: null }> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException("User not found");

    const previousAvatar = user.avatar;
    user.avatar = null;
    await this.users.save(user);
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "USER_PROFILE_UPDATE",
      resourceType: "user",
      resourceId: userId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { fieldsChanged: ["avatar"] },
    });

    await this.bestEffortDeleteIfOwned(previousAvatar, userId);

    return { avatar: null };
  }

  /**
   * Never fails the caller's request — the DB/audit mutation has already
   * succeeded by the time this runs. `extractKey` returning `null` (a
   * legacy free-text URL, or any URL this provider does not recognize as
   * its own) means no delete is attempted at all (UC-AVATARUPLOAD-06 AC3).
   */
  private async bestEffortDeleteIfOwned(previousAvatar: string | null, userId: string): Promise<void> {
    if (!previousAvatar) return;
    const oldKey = this.storage.extractKey(previousAvatar);
    if (!oldKey) return;
    try {
      await this.storage.delete(oldKey);
    } catch (err) {
      this.logger.warn(`Failed to delete previous avatar file for user ${userId} (key: ${oldKey}): ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
