import PortalBookmark from "@/features/admin/PortalBookmark";
import { headers } from "next/headers";

export default async function PortalEntry() {
  if (process.env.NODE_ENV === "development") {
    const host = (await headers()).get("host");
    if (host === "127.0.0.1:4310" || (process.env.OPS_DEMO === "1" && host === "127.0.0.1:4320")) {
      const { default: DemoPortal } = await import("./DemoPortal");
      return <DemoPortal />;
    }
  }
  return <PortalBookmark />;
}
