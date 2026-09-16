"use client";
import { useEffect, useRef, useState } from "react";
import { apiFetch, apiUploadFile, ApiClientError } from "../../../lib/api";
import { Button, ErrorState, Input, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface Me {
  id: string;
  phone: string;
  displayName: string | null;
  avatar: string | null;
}

/**
 * Client-side pre-check constants (feature: avatar-upload,
 * docs/features/avatar-upload/ARCHITECTURE.md §G/§H). Mirror the backend's
 * own defaults (`AVATAR_MAX_FILE_SIZE_BYTES` / `storage.avatar.allowedMimeTypes`)
 * purely for fast client-side feedback — the server re-validates
 * authoritatively (magic-byte sniffing for type, hard multipart limit for
 * size) regardless of what this check allows through.
 */
const AVATAR_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const AVATAR_ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * Screen: profile (User Web.dc.html near-identical to Mobile.dc.html
 * `is.profile`) — GET /auth/me, PATCH /users/me. C3 (OPEN_ISSUES.md,
 * APPROVED): displayName is editable; phone is read-only (not part of the
 * approved PATCH /users/me scope).
 *
 * Avatar upload/remove (feature: avatar-upload,
 * docs/features/avatar-upload/{USE_CASES,ARCHITECTURE}.md):
 * POST /users/me/avatar (multipart, field "avatar") to upload/replace,
 * DELETE /users/me/avatar to revert to initials. Both endpoints are
 * own-user-scoped structurally (no :id param) and return the minimal
 * `{ avatar: string | null }` shape — see ARCHITECTURE.md §G.
 */
export default function ProfilePage() {
  const [me, setMe] = useState<Me | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [avatar, setAvatar] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarRemoving, setAvatarRemoving] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiFetch<Me>("/auth/me")
      .then((data) => {
        setMe(data);
        setDisplayName(data.displayName ?? "");
        setAvatar(data.avatar);
      })
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Không tải được dữ liệu"))
      .finally(() => setLoading(false));
  }, []);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await apiFetch("/users/me", { method: "PATCH", body: JSON.stringify({ displayName: displayName.trim() }) });
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
    } finally {
      setSaving(false);
    }
  }

  function onPickAvatarFile() {
    fileInputRef.current?.click();
  }

  async function onAvatarFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // UC-AVATARUPLOAD-05: no file chosen (dialog cancelled) is a no-op —
    // never fire an upload, never show an error.
    if (!file) return;

    setAvatarError(null);

    // Fast client-side feedback (UC-AVATARUPLOAD-02/03 main flow, step 2) —
    // never authoritative; the server re-checks both independently.
    if (file.size > AVATAR_MAX_FILE_SIZE_BYTES) {
      setAvatarError("Ảnh vượt quá dung lượng cho phép (tối đa 5MB).");
      e.target.value = "";
      return;
    }
    if (!AVATAR_ALLOWED_MIME_TYPES.includes(file.type)) {
      setAvatarError("Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP.");
      e.target.value = "";
      return;
    }

    setAvatarUploading(true);
    try {
      const formData = new FormData();
      formData.append("avatar", file);
      const result = await apiUploadFile<{ avatar: string }>("/users/me/avatar", formData);
      setAvatar(result.avatar);
    } catch (err) {
      // Each backend code (VALIDATION_ERROR / AVATAR_TOO_LARGE /
      // AVATAR_INVALID_TYPE / STORAGE_WRITE_FAILED) carries its own distinct
      // Vietnamese message (ARCHITECTURE.md §G) — surfaced verbatim so the
      // four exception flows are visually/textually distinguishable, not
      // collapsed into one generic message.
      setAvatarError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra khi tải ảnh lên.");
    } finally {
      setAvatarUploading(false);
      e.target.value = "";
    }
  }

  async function onRemoveAvatar() {
    setAvatarError(null);
    setAvatarRemoving(true);
    try {
      const result = await apiFetch<{ avatar: null }>("/users/me/avatar", { method: "DELETE" });
      setAvatar(result.avatar);
    } catch (err) {
      setAvatarError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra khi xóa ảnh.");
    } finally {
      setAvatarRemoving(false);
    }
  }

  const initials = displayName.trim() ? displayName.trim()[0].toUpperCase() : "?";

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 420 }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Hồ sơ</h1>
        {loading && <Skeleton />}
        {error && <ErrorState message={error} />}
        {me && (
          <form onSubmit={onSave} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)", marginTop: "var(--spacing-16)" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)" }}>
              {avatar ? (
                <img
                  src={avatar}
                  alt="Ảnh đại diện"
                  width={80}
                  height={80}
                  style={{
                    width: 80,
                    height: 80,
                    borderRadius: "50%",
                    objectFit: "cover",
                    border: "1px solid var(--color-border-default)",
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 80,
                    height: 80,
                    borderRadius: "50%",
                    background: "var(--color-action-secondary)",
                    color: "var(--color-action-primary)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 28,
                    fontWeight: 700,
                  }}
                >
                  {initials}
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={onAvatarFileChange}
                style={{ display: "none" }}
              />
              <div style={{ display: "flex", gap: "var(--spacing-8)" }}>
                <Button type="button" variant="secondary" onClick={onPickAvatarFile} disabled={avatarUploading || avatarRemoving}>
                  {avatarUploading ? "Đang tải lên..." : "Đổi ảnh đại diện"}
                </Button>
                {avatar && (
                  <Button type="button" variant="ghost" onClick={onRemoveAvatar} disabled={avatarUploading || avatarRemoving}>
                    {avatarRemoving ? "Đang xóa..." : "Xóa ảnh đại diện"}
                  </Button>
                )}
              </div>
              {avatarError && <ErrorState message={avatarError} />}
            </div>

            <label style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
              <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Tên</span>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={120} />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
              <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Số điện thoại</span>
              <Input value={me.phone} disabled />
            </label>
            {saved && <p style={{ color: "var(--color-status-success)" }}>Đã lưu.</p>}
            <Button type="submit" disabled={saving}>
              {saving ? "Đang lưu..." : "Lưu"}
            </Button>
          </form>
        )}
      </div>
    </NavShell>
  );
}
