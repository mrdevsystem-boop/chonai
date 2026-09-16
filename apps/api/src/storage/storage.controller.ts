import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { join, resolve, sep } from "path";
import { Controller, Get, NotFoundException, Param, Res } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Response } from "express";
import { AppConfig } from "../config/configuration";
import { AVATAR_FILENAME_PATTERN, EXTENSION_TO_MIME } from "./local-disk-storage.provider";

/**
 * Feature: avatar-upload (ARCHITECTURE.md §F/§G). Deliberately
 * unauthenticated — an `<img src>` tag cannot send an Authorization header,
 * so the URL stored in `user.avatar` must be independently fetchable. The
 * only protection is the filename's own unguessability (a randomUUID()),
 * the same threat model as a public-read S3 object URL (parity with the
 * eventual S3 target, not a regression from it — disclosed, not an
 * oversight; see ARCHITECTURE.md §J.4).
 *
 * `:filename` is regex-validated before any filesystem access, and the
 * resolved absolute path is re-checked against the expected `avatars/`
 * directory as defense in depth (redundant with the regex, which already
 * forbids `/` and `..`, but cheap insurance against a future regex edit
 * being wrong).
 */
@Controller("storage/local/avatars")
export class StorageController {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  private get avatarsDir(): string {
    const { uploadRoot } = this.config.get("storage", { infer: true }).local;
    return resolve(process.cwd(), uploadRoot, "avatars");
  }

  @Get(":filename")
  async serve(@Param("filename") filename: string, @Res() res: Response): Promise<void> {
    if (!AVATAR_FILENAME_PATTERN.test(filename)) {
      // Bare 404, never 400 — never confirm "the pattern was almost right".
      throw new NotFoundException();
    }

    const avatarsDir = this.avatarsDir;
    const filePath = resolve(join(avatarsDir, filename));
    if (!filePath.startsWith(avatarsDir + sep)) {
      // Defense in depth — unreachable given the regex above, kept anyway.
      throw new NotFoundException();
    }

    try {
      await stat(filePath);
    } catch {
      throw new NotFoundException();
    }

    const extension = filename.split(".").pop() as string;
    res.setHeader("Content-Type", EXTENSION_TO_MIME[extension] ?? "application/octet-stream");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    // Override the global helmet() default (main.ts) of
    // `Cross-Origin-Resource-Policy: same-origin` for this route only. This
    // endpoint exists specifically to be loaded cross-origin via a plain
    // `<img src>` tag from Web/Admin (different origin/port than the API) —
    // see ARCHITECTURE.md §F/§J. Every other route keeps helmet's stricter
    // same-origin default; this is a per-route override, not a global
    // relaxation, since no other route in this app is meant to be embedded
    // cross-origin.
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    createReadStream(filePath).pipe(res);
  }
}
