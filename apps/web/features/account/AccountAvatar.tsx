"use client";
import { useEffect, useState, type ReactNode } from "react";
import { UserRound } from "lucide-react";
import {
  accountUpdated,
  currentAccount,
  sessionChanged,
} from "@/lib/auth/session";
import "./avatar.css";

export function AvatarImage({
  src,
  className,
  fallback,
}: {
  src?: string | null;
  className: string;
  fallback?: ReactNode;
}) {
  const [failed, setFailed] = useState<string>();
  return src && failed !== src ? (
    <img
      className={className}
      src={src}
      alt=""
      onError={() => setFailed(src)}
      referrerPolicy="no-referrer"
    />
  ) : fallback !== undefined ? (
    <span className={className} aria-hidden="true">
      {fallback}
    </span>
  ) : (
    <UserRound className={className} aria-hidden="true" />
  );
}
export default function AccountMenuAvatar() {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const refresh = () => setUrl(currentAccount()?.avatarUrl ?? null);
    refresh();
    window.addEventListener(sessionChanged, refresh);
    window.addEventListener(accountUpdated, refresh);
    return () => {
      window.removeEventListener(sessionChanged, refresh);
      window.removeEventListener(accountUpdated, refresh);
    };
  }, []);
  return <AvatarImage src={url} className="account-menu-avatar" />;
}
