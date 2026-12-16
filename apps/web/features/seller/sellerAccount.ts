import { readLocal } from "@/lib/storage/demoStore";
import { read } from "@/features/catalog/model";

export const demoSeller = {
  email: "seller.nhamay@example.com",
  shopId: "nha-may",
  shopName: "Nhà Mây",
};

export const sellerApplicationKey = (email: string) =>
  "enab:seller:onboarding:" + encodeURIComponent(email);

export function readSellerAccess() {
  const session = read<unknown>("buyer-session", "");
  const email = typeof session === "string" ? session.trim().toLowerCase() : "";
  if (!email) return { status: "guest" } as const;
  if (email === demoSeller.email)
    return { status: "approved", email, shopId: demoSeller.shopId } as const;
  const submitted = readLocal(sellerApplicationKey(email), null) !== null;
  return { status: submitted ? "pending" : "eligible", email } as const;
}
