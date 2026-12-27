"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useRef, useState } from "react";
import { avatarMaxBytes, avatarMimeTypes } from "@enab/shared/account";
import { currentAccount, updateAccountAvatar } from "@/lib/auth/session";
import { accountRequest } from "./account-api";
import { AvatarImage } from "./AccountAvatar";

export default function AvatarEditor({
  ownerId,
  avatarUrl,
  onSaved,
}: {
  ownerId: string;
  avatarUrl: string | null;
  onSaved: (url: string | null) => void;
}) {
  const ui = useTranslation();
  const input = useRef<HTMLInputElement>(null),
    saving = useRef(false);
  const [file, setFile] = useState<File>(),
    [preview, setPreview] = useState<string>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  useEffect(() => {
    if (!file) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  function choose(next?: File) {
    if (!next || saving.current) return;
    setError("");
    setNotice("");
    if (!avatarMimeTypes.some((type) => type === next.type)) {
      setError("Chọn ảnh JPG, PNG hoặc WebP.");
      return;
    }
    if (!next.size || next.size > avatarMaxBytes) {
      setError("Ảnh tối đa 2 MB và không được để trống.");
      return;
    }
    setFile(next);
  }
  async function save(remove = false) {
    if (
      saving.current ||
      (!remove && !file) ||
      currentAccount()?.id !== ownerId
    )
      return;
    saving.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const body = remove
        ? undefined
        : await new Promise<{ mimeType: string; dataBase64: string }>(
            (resolve, reject) => {
              const reader = new FileReader();
              reader.onerror = () =>
                reject(Error("Không thể đọc ảnh. Vui lòng chọn lại."));
              reader.onload = () =>
                resolve({
                  mimeType: file!.type,
                  dataBase64: String(reader.result).split(",")[1] ?? "",
                });
              reader.readAsDataURL(file!);
            },
          );
      const result = await accountRequest<{ avatarUrl: string | null }>(
        "/avatar",
        remove ? "DELETE" : "POST",
        body,
      );
      updateAccountAvatar(ownerId, result.avatarUrl);
      onSaved(result.avatarUrl);
      setFile(undefined);
      setNotice(remove ? "Đã xóa ảnh đại diện." : "Đã lưu ảnh đại diện.");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Không thể lưu ảnh. Vui lòng thử lại.",
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <div
      className="buyer-avatar-editor"
      role="group"
      aria-label={ui("Ảnh đại diện")}
      aria-busy={busy}
    >
      <div className="buyer-avatar-preview">
        <AvatarImage
          src={preview || avatarUrl}
          className="account-profile-avatar"
        />
      </div>
      <div className="buyer-avatar-controls">
        <h3>{ui("Ảnh đại diện")}</h3>
        <p>JPG, PNG hoặc WebP · tối đa 2 MB. Ảnh được cắt vuông ở giữa.</p>
        <p className="buyer-avatar-privacy">
          Chọn ảnh bạn đồng ý hiển thị công khai.
        </p>
        <input
          ref={input}
          type="file"
          accept={avatarMimeTypes.join(",")}
          aria-label="Chọn tệp ảnh đại diện"
          hidden
          disabled={busy}
          onChange={(e) => {
            choose(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className="buyer-avatar-actions">
          <button
            type="button"
            className="ck-button ck-secondary"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {ui("Chọn ảnh")}
          </button>
          {file && (
            <>
              <button
                type="button"
                className="ck-button"
                disabled={busy}
                onClick={() => void save()}
              >
                {busy ? "Đang lưu ảnh…" : "Lưu ảnh"}
              </button>
              <button
                type="button"
                className="ck-button ck-secondary"
                disabled={busy}
                onClick={() => {
                  setFile(undefined);
                  setError("");
                  setNotice("");
                }}
              >
                Hủy chọn
              </button>
            </>
          )}
          {!file && avatarUrl && (
            <button
              type="button"
              className="ck-button ck-secondary"
              disabled={busy}
              onClick={() => void save(true)}
            >
              {busy ? "Đang xóa ảnh…" : "Xóa ảnh"}
            </button>
          )}
        </div>
        {file && (
          <p className="buyer-avatar-filename">{file.name} · Chưa lưu</p>
        )}
        {error && (
          <p className="ck-alert ck-error" role="alert">
            {error}
          </p>
        )}
        <p className="buyer-avatar-notice" role="status">
          {notice}
        </p>
      </div>
    </div>
  );
}
