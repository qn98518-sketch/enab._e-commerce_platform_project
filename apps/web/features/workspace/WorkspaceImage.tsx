"use client";
import { useEffect, useState } from "react";
import { readWorkspaceBlob } from "./api";
export default function WorkspaceImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true,
      object = "";
    setUrl("");
    setFailed(false);
    if (!src.startsWith("image:")) {
      setUrl(src);
      return;
    }
    void readWorkspaceBlob("/files/" + encodeURIComponent(src.slice(6)))
      .then((b) => {
        object = URL.createObjectURL(b);
        if (live) setUrl(object);
        else URL.revokeObjectURL(object);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
      if (object) URL.revokeObjectURL(object);
    };
  }, [src]);
  if (failed) return <span role="status">Không tải được ảnh.</span>;
  return url ? (
    <img
      src={url}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  ) : (
    <span role="status">Đang tải ảnh…</span>
  );
}
