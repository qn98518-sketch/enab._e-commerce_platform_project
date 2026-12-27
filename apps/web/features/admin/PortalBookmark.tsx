"use client";

import { useEffect } from "react";
import { adminHref, adminSection } from "@/features/admin/navigation";

// Old bookmarks use a hash which is only available in the browser.
export default function PortalBookmark() {
  useEffect(() => {
    const section = adminSection(
      location.hash.slice(1) ||
        new URLSearchParams(location.search).get("section"),
    );
    location.replace(adminHref(section ?? "guide"));
  }, []);
  return (
    <p role="status">
      Đang mở <a href="/admin">trang quản trị</a>…
    </p>
  );
}
