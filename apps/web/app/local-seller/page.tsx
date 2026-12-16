import { headers } from "next/headers";
import { notFound } from "next/navigation";
import LocalSeller from "./LocalSeller";
export const metadata = {
  title: "Kiểm tra Seller Hub | enab.",
  robots: { index: false },
};
export default async function ReviewPage() {
  const host = (await headers()).get("host");
  if (
    process.env.ENAB_LOCAL_REVIEW !== "1" ||
    !host ||
    !/^localhost:\d+$/.test(host)
  )
    notFound();
  return <LocalSeller />;
}
