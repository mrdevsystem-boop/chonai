import { randomBytes, randomUUID } from "crypto";
import { mkdir, rename, unlink, writeFile } from "fs/promises";
import { join, resolve, sep } from "path";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppConfig } from "../config/configuration";
import { StorageProvider, StoredFile } from "./storage.port";

/**
 * Feature: avatar-upload (ARCHITECTURE.md §F). Framework-agnostic on
 * purpose — thrown when the underlying write fails, translated by the
 * caller (UsersService) into a NestJS HttpException (StorageWriteFailedException).
 */
export class StorageWriteError extends Error {
  constructor(cause: unknown) {
    super(`Storage write failed: ${cause instanceof Error ? cause.message : String(cause)}`);
    this.name = "StorageWriteError";
  }
}

/** mimeType -> extension. The only source of a stored file's extension — never the client's original filename. */
const MIME_TO_EXTENSION: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

/** Inverse table for the serving route's Content-Type header. */
export const EXTENSION_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** Matches exactly what upload() below ever produces: a randomUUID() plus one of the allowed extensions. Used by both extractKey() here and StorageController's route-param validation. */
export const AVATAR_FILENAME_PATTERN = /^[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/;

const AVATARS_SUBDIR = "avatars";

/**
 * ARCHITECTURE.md §F. Files land under `<uploadRoot>/avatars/<uuid>.<ext>`,
 * outside `apps/api/src` so they are never compiled/bundled. Write path is
 * write-then-atomic-rename so a crash mid-write can only ever leave an
 * orphaned `.tmp` file, never a half-written file at a URL clients hold.
 */
@Injectable()
export class LocalDiskStorageProvider implements StorageProvider {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  private get uploadRoot(): string {
    return resolve(process.cwd(), this.config.get("storage", { infer: true }).local.uploadRoot);
  }

  private get publicBaseUrl(): string {
    return this.config.get("storage", { infer: true }).local.publicBaseUrl;
  }

  private get avatarsDir(): string {
    return join(this.uploadRoot, AVATARS_SUBDIR);
  }

  async upload(buffer: Buffer, mimeType: string): Promise<StoredFile> {
    const extension = MIME_TO_EXTENSION[mimeType];
    if (!extension) {
      // Defensive only — callers must validate mimeType before calling this.
      throw new StorageWriteError(`Unsupported mimeType "${mimeType}"`);
    }

    const filename = `${randomUUID()}${extension}`;
    const finalPath = join(this.avatarsDir, filename);
    const tempPath = join(this.avatarsDir, `${filename}.${randomBytes(6).toString("hex")}.tmp`);

    try {
      await mkdir(this.avatarsDir, { recursive: true });
      await writeFile(tempPath, buffer);
      await rename(tempPath, finalPath); // atomic on POSIX and NTFS
    } catch (err) {
      await unlink(tempPath).catch(() => undefined); // best-effort cleanup, never mask the original error
      throw new StorageWriteError(err);
    }

    const key = `${AVATARS_SUBDIR}/${filename}`;
    return { url: this.buildUrl(filename), key };
  }

  async delete(key: string): Promise<void> {
    const filename = this.filenameFromKey(key);
    if (!filename) return; // not a key shape we ever produced — nothing to do
    const path = join(this.avatarsDir, filename);
    if (!this.isUnderAvatarsDir(path)) return; // defense in depth, mirrors the serving route's check
    try {
      await unlink(path);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return; // idempotent
      throw err;
    }
  }

  /**
   * Host/port-drift tolerant by design (ARCHITECTURE.md §F): matches only
   * the URL's pathname, never its host/port. This machine's LAN IP changes
   * between sessions (documented in docs/AGENTIC_PROCESS.md), so an avatar
   * uploaded under one `STORAGE_LOCAL_PUBLIC_BASE_URL` must still be
   * recognized as "ours" after the configured base URL's host changes —
   * otherwise the old file would leak on disk forever, never cleaned up.
   */
  extractKey(url: string): string | null {
    let pathname: string;
    try {
      pathname = new URL(url).pathname;
    } catch {
      return null; // not an absolute URL at all (e.g. malformed legacy value)
    }
    const match = pathname.match(/^\/api\/v1\/storage\/local\/avatars\/([^/]+)$/);
    if (!match) return null;
    const filename = match[1];
    if (!AVATAR_FILENAME_PATTERN.test(filename)) return null;
    return `${AVATARS_SUBDIR}/${filename}`;
  }

  private buildUrl(filename: string): string {
    return `${this.publicBaseUrl}/api/v1/storage/local/avatars/${filename}`;
  }

  private filenameFromKey(key: string): string | null {
    const prefix = `${AVATARS_SUBDIR}/`;
    if (!key.startsWith(prefix)) return null;
    const filename = key.slice(prefix.length);
    if (!AVATAR_FILENAME_PATTERN.test(filename)) return null;
    return filename;
  }

  private isUnderAvatarsDir(path: string): boolean {
    const resolved = resolve(path);
    const dir = resolve(this.avatarsDir);
    return resolved.startsWith(dir + sep);
  }
}
