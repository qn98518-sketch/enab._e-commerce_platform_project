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
  useEffect(() => {
    let live = true,
      object = "";
    setUrl("");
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
      .catch(() => {});
    return () => {
      live = false;
      if (object) URL.revokeObjectURL(object);
    };
  }, [src]);
  return url ? (
    <img src={url} alt={alt} className={className} />
  ) : (
    <span role="status">Đang tải ảnh…</span>
  );
}
