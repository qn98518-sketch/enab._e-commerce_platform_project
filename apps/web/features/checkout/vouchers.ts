export const vouchers = [
  {
    code: "ENAB10",
    rate: 10,
    cap: 30_000,
    minimum: 0,
    expiresAt: "2028-01-01T00:00:00+07:00",
    expiresOn: "31/12/2027",
  },
  {
    code: "ENABOLD",
    rate: 10,
    cap: 30_000,
    minimum: 0,
    expiresAt: "2026-01-01T00:00:00+07:00",
    expiresOn: "31/12/2025",
  },
] as const;

export const expiredVoucherReason =
  "Đã hết hạn vì thời gian áp dụng đã kết thúc.";
export const findVoucher = (code: string) =>
  vouchers.find((offer) => offer.code === code.trim().toUpperCase());
export const isVoucherExpired = (
  offer: (typeof vouchers)[number],
  now = Date.now(),
) => now >= Date.parse(offer.expiresAt);
