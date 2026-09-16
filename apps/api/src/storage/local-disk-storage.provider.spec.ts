import { mkdtempSync, existsSync, readdirSync, writeFileSync, rmSync } from "fs";
import { readFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { LocalDiskStorageProvider, StorageWriteError } from "./local-disk-storage.provider";

/**
 * Feature: avatar-upload (docs/features/avatar-upload/ARCHITECTURE.md §F, §P).
 * Exercised against a real temp directory on disk (not a mocked `fs`), per
 * this project's standing evidence-based-verification rule and ARCHITECTURE.md
 * §P's own test-strategy contract for this class.
 */
describe("LocalDiskStorageProvider", () => {
  let tempRoot: string;
  let config: any;
  let provider: LocalDiskStorageProvider;
  const publicBaseUrl = "http://localhost:3000";

  function makeConfig(uploadRoot: string, baseUrl = publicBaseUrl) {
    return {
      get: jest.fn(() => ({
        driver: "local",
        local: { uploadRoot, publicBaseUrl: baseUrl },
        avatar: { maxFileSizeBytes: 5 * 1024 * 1024, allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"] },
      })),
    };
  }

  beforeEach(() => {
    tempRoot = mkdtempSync(join(tmpdir(), "chonai-avatar-test-"));
    config = makeConfig(tempRoot);
    provider = new LocalDiskStorageProvider(config as any);
  });

  afterEach(() => {
    rmSync(tempRoot, { recursive: true, force: true });
  });

  describe("upload()", () => {
    it("writes a file under <uploadRoot>/avatars/ whose name matches <uuid>.<ext>, and returns a matching url + key", async () => {
      const buffer = Buffer.from("fake-jpeg-bytes");
      const result = await provider.upload(buffer, "image/jpeg");

      expect(result.key).toMatch(/^avatars\/[0-9a-f-]{36}\.jpg$/);
      const filename = result.key.split("/")[1];
      expect(result.url).toBe(`${publicBaseUrl}/api/v1/storage/local/avatars/${filename}`);

      const avatarsDir = join(tempRoot, "avatars");
      expect(existsSync(join(avatarsDir, filename))).toBe(true);

      // No leftover .tmp file after a successful write.
      const entries = readdirSync(avatarsDir);
      expect(entries).toEqual([filename]);
    });

    it("actually persists the exact bytes written", async () => {
      const buffer = Buffer.from("some real bytes to round-trip");
      const result = await provider.upload(buffer, "image/png");
      const filename = result.key.split("/")[1];
      const written = await readFile(join(tempRoot, "avatars", filename));
      expect(Buffer.compare(written, buffer)).toBe(0);
    });

    it.each([
      ["image/jpeg", "jpg"],
      ["image/png", "png"],
      ["image/webp", "webp"],
    ])("produces the correct extension for %s", async (mime, ext) => {
      const result = await provider.upload(Buffer.from("x"), mime);
      expect(result.key.endsWith(`.${ext}`)).toBe(true);
    });

    it("rejects an unsupported mimeType and writes nothing to disk", async () => {
      await expect(provider.upload(Buffer.from("x"), "application/pdf")).rejects.toBeInstanceOf(StorageWriteError);
      // Nothing under uploadRoot at all — mkdir(avatars/) never even needed to run
      // for this rejection path, since the extension lookup fails first.
      expect(existsSync(join(tempRoot, "avatars"))).toBe(false);
    });

    it("simulated write failure: rejects with StorageWriteError and leaves no file behind", async () => {
      // Block the avatars/ directory from ever being created by pre-occupying
      // that exact path with a plain file — mkdir(..., {recursive:true}) then
      // fails (ENOTDIR/EEXIST depending on platform), forcing the same
      // failure path a real disk-full/permission error would take, without
      // relying on platform-specific chmod semantics (unreliable on
      // Windows/NTFS, which this machine runs).
      writeFileSync(join(tempRoot, "avatars"), "not a directory");

      await expect(provider.upload(Buffer.from("x"), "image/jpeg")).rejects.toBeInstanceOf(StorageWriteError);

      // The blocking file is still there, untouched, and no stray temp/final
      // file was created anywhere else under tempRoot.
      const entries = readdirSync(tempRoot);
      expect(entries).toEqual(["avatars"]);
    });
  });

  describe("delete()", () => {
    it("removes an existing file from disk", async () => {
      const { key } = await provider.upload(Buffer.from("x"), "image/jpeg");
      const filename = key.split("/")[1];
      const filePath = join(tempRoot, "avatars", filename);
      expect(existsSync(filePath)).toBe(true);

      await provider.delete(key);

      expect(existsSync(filePath)).toBe(false);
    });

    it("is idempotent: deleting an already-missing key does not throw", async () => {
      await expect(provider.delete("avatars/00000000-0000-0000-0000-000000000000.jpg")).resolves.toBeUndefined();
    });

    it("no-ops (does not throw, does not touch fs) for a key shape it never produced", async () => {
      await expect(provider.delete("not-a-real-key")).resolves.toBeUndefined();
      await expect(provider.delete("avatars/../../etc/passwd")).resolves.toBeUndefined();
    });
  });

  describe("extractKey() — 'is this ours?' determination (critical for never deleting a legacy URL)", () => {
    it("returns the correct key for a URL this provider just produced", async () => {
      const { url, key } = await provider.upload(Buffer.from("x"), "image/jpeg");
      expect(provider.extractKey(url)).toBe(key);
    });

    it("returns null for an arbitrary external URL never produced by this system", () => {
      expect(provider.extractKey("https://example.com/pic.jpg")).toBeNull();
    });

    it("returns null for a legacy free-text avatar value that isn't even a URL", () => {
      expect(provider.extractKey("not-a-url-at-all")).toBeNull();
    });

    it("returns null for the right pathname prefix but an invalid filename segment", () => {
      expect(provider.extractKey(`${publicBaseUrl}/api/v1/storage/local/avatars/not-a-uuid.jpg`)).toBeNull();
      expect(provider.extractKey(`${publicBaseUrl}/api/v1/storage/local/avatars/12345678-1234-1234-1234-123456789012.gif`)).toBeNull();
    });

    it("returns null for a well-formed URL whose pathname simply isn't the avatars route", () => {
      expect(provider.extractKey(`${publicBaseUrl}/api/v1/some/other/path.jpg`)).toBeNull();
    });

    it("is host/port-drift tolerant: matches on pathname alone, regardless of host or port (LAN-IP-drift case, ARCHITECTURE.md §F)", async () => {
      const { key, url } = await provider.upload(Buffer.from("x"), "image/jpeg");
      const filename = key.split("/")[1];

      // Same pathname served from a completely different host/port than this
      // provider's currently-configured publicBaseUrl — must still resolve,
      // not return null, per the documented LAN-IP-drift rationale.
      const driftedUrl = `http://192.168.1.9:4000/api/v1/storage/local/avatars/${filename}`;
      expect(provider.extractKey(driftedUrl)).toBe(key);

      // Sanity: also true for https vs http.
      const httpsUrl = url.replace("http://", "https://");
      expect(provider.extractKey(httpsUrl)).toBe(key);
    });
  });
});
