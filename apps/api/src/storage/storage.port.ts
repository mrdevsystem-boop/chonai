/**
 * Feature: avatar-upload (docs/features/avatar-upload/ARCHITECTURE.md §E).
 * Swappable storage seam (Owner directive): a `LocalDiskStorageProvider` is
 * the only implementation built this round; a future `S3StorageProvider`
 * implements the identical interface with zero change to any caller. No
 * avatar-specific policy (size/MIME allowlist) is baked in here on purpose
 * — that stays a caller-supplied concern (see UsersService.uploadAvatar) so
 * this same port/provider pair is reusable, unmodified, by any future
 * image-upload feature (e.g. a banner upload).
 */
export const STORAGE_PROVIDER = "STORAGE_PROVIDER";

export interface StoredFile {
  /** Fully-qualified, publicly-fetchable URL — the value callers persist and render as-is (an <img src>). */
  url: string;
  /** Opaque, provider-owned key. Callers must treat this as a black box — never parse it, never construct one by hand — and pass it back only to delete(). */
  key: string;
}

export interface StorageProvider {
  /** Stores `buffer` and returns its public URL + a deletable key. `mimeType` must already be caller-validated — the provider does not police policy, only mechanics. */
  upload(buffer: Buffer, mimeType: string): Promise<StoredFile>;

  /** Deletes the file identified by `key`. Idempotent: deleting an already-gone file is not an error. */
  delete(key: string): Promise<void>;

  /**
   * Returns the provider-specific key if `url` was produced by THIS
   * provider's own upload() (any past or present instance of it — matching
   * must be host/port-drift tolerant, see LocalDiskStorageProvider.extractKey
   * for why); returns null if `url` is unrecognized (a legacy free-text URL,
   * an externally-set URL, or a URL a *different* provider produced).
   * Callers must never call delete() when this returns null.
   */
  extractKey(url: string): string | null;
}
