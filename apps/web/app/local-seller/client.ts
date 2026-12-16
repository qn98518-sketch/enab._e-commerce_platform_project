import { z } from "zod";
const order = z.object({
  id: z.uuid(),
  reference: z.string(),
  status: z.string(),
});
const count = z.object({ id: z.uuid() }).array();
const balance = z.object({
  net: z.string(),
  paid: z.string(),
  pending: z.string(),
});
export class SessionError extends Error {}
export function sellerClient(token: string) {
  async function call<T>(
    path: string,
    schema: z.ZodType<T>,
    method = "GET",
    body?: object,
  ): Promise<T> {
    const response = await fetch("http://127.0.0.1:3100/api/seller/" + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(10000),
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json();
    if ([401, 403].includes(response.status))
      throw new SessionError("Kiểm tra mã phiên và quyền chủ cửa hàng.");
    if (response.status === 409)
      throw new Error("Dữ liệu đã thay đổi. Hãy tải lại.");
    if (!response.ok) throw new Error("Không thể tải dữ liệu. Hãy thử lại.");
    return schema.parse(payload.data);
  }
  const preferences = z.object({ simple: z.boolean() });
  return {
    async load() {
      // Check the session before requesting store data in parallel.
      const prefs = await call("preferences", preferences);
      const [orders, alerts, finance, profit, returns, tickets, offers] =
        await Promise.all([
          call(
            "orders",
            z.object({ pending: z.number(), items: order.array() }),
          ),
          call("notifications", z.object({ unread: z.number() })),
          call("finance/summary", balance),
          call("finance/profit", z.object({ estimated_profit: z.string() })),
          call("returns", count),
          call("tickets", count),
          call("promotions", count),
        ]);
      return {
        simple: prefs.simple,
        orders,
        alerts,
        finance,
        profit,
        returns,
        tickets,
        offers,
      };
    },
    preference: (simple: boolean) =>
      call("preferences", preferences, "PUT", { simple }),
    advance: (id: string, action: "confirm" | "prepare") =>
      call(
        "orders/" + z.uuid().parse(id) + "/" + action,
        z.object({ status: z.string() }),
        "POST",
      ),
  };
}
export type Snapshot = Awaited<
  ReturnType<ReturnType<typeof sellerClient>["load"]>
>;
