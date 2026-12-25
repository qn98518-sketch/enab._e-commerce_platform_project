import { findVoucher, isVoucherExpired } from "@/features/checkout/vouchers";

// Demo preview only. No order, payment or entitlement is created by this request.
export function GET(request: Request) {
  if (process.env.NEXT_PUBLIC_API_BASE)
    return Response.json(
      { message: "Sử dụng báo giá checkout đã xác thực từ máy chủ." },
      { status: 410, headers: { "Cache-Control": "no-store" } },
    );
  const params = new URL(request.url).searchParams;
  const code = params.get("code") ?? "";
  const offer = findVoucher(code);
  const now = Date.now();
  const valid = !code || (offer && !isVoucherExpired(offer, now));
  return Response.json(
    { serverTime: new Date(now).toISOString(), valid: Boolean(valid) },
    { status: valid ? 200 : 409, headers: { "Cache-Control": "no-store" } },
  );
}
