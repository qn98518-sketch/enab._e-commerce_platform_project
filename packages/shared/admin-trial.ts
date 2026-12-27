// Synthetic exercises only. This state never references a real order, account or payment.
import { z } from "zod";
const money = z.number().int().positive().max(1_000_000_000);
const actor = z.enum(["A", "B"]);
const label = z.string().trim().min(1).max(120);
const source = z.enum(["auction", "donate"]);
export const trialEvent = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("start"),
    tag: z.enum(["pwd", "support_center"]),
    donations: z.boolean(),
  }),
  z.object({
    type: z.literal("advance"),
    minutes: z.number().int().min(1).max(1440),
  }),
  z.object({
    type: z.literal("lot"),
    name: label,
    opening: money,
    step: money,
    minutes: z.number().int().positive().max(120),
  }),
  z.object({ type: z.literal("bid"), actor, amount: money }),
  z.object({ type: z.literal("chat"), actor, body: label }),
  z.object({
    type: z.literal("moderate"),
    index: z.number().int().nonnegative(),
    reason: label,
  }),
  z.object({ type: z.literal("donate"), actor, amount: money }),
  z.object({ type: z.literal("pay"), actor }),
  z.object({ type: z.literal("callback"), source, key: label, amount: money }),
  z.object({ type: z.literal("match"), source }),
  z.object({ type: z.literal("refund"), source, reason: label }),
  z.object({ type: z.literal("ship"), tracking: label }),
  z.object({ type: z.literal("complain"), actor, reason: label }),
  z.object({ type: z.literal("receive"), actor }),
  z.object({
    type: z.literal("order"),
    action: z.enum(["resolve", "cancel", "complete", "flag"]),
    reason: label,
  }),
  z.object({
    type: z.literal("control"),
    action: z.enum([
      "open",
      "pause",
      "resume",
      "cancel",
      "end",
      "stop",
      "revoke",
    ]),
  }),
  z.object({
    type: z.literal("payout"),
    verified: z.literal(true),
    approved: z.literal(true),
  }),
  z.object({ type: z.literal("record"), receipt: label }),
  z.object({ type: z.literal("reset") }),
]);
export type TrialEvent = z.infer<typeof trialEvent>;
type Tx = {
  amount: number;
  actor: string;
  status: "pending" | "exception" | "confirmed" | "matched" | "refunded";
  reason?: string;
};
export type TrialState = {
  minute: number;
  tag?: string;
  on: boolean;
  donations: boolean;
  lot?: {
    name: string;
    opening: number;
    step: number;
    end: number;
    status: string;
  };
  bids: { actor: string; amount: number; at: number }[];
  chat: {
    actor: string;
    body: string;
    at: number;
    hidden: boolean;
    reason?: string;
  }[];
  order?: {
    winner: string;
    amount: number;
    due: number;
    status: string;
    tracking?: string;
    reason?: string;
    before?: string;
  };
  auction?: Tx;
  donate?: Tx;
  payout?: string;
  receipt?: string;
  callbacks: { source: string; amount: number; key: string; ok: boolean }[];
  log: { type: string; at: number }[];
};
export const emptyTrial = (): TrialState => ({
  minute: 0,
  on: false,
  donations: false,
  bids: [],
  chat: [],
  callbacks: [],
  log: [],
});
function requireStep(
  ok: unknown,
  reason = "Không thể thực hiện ở trạng thái hiện tại.",
): asserts ok {
  if (!ok) throw new Error(reason);
}
export function simulate(state: TrialState, event: TrialEvent): TrialState {
  const e = trialEvent.parse(event);
  if (e.type === "reset") return emptyTrial();
  const s = structuredClone(state),
    l = s.lot,
    o = s.order;
  const live = s.on && !!s.tag && s.minute < 120;
  const winner = (id: string) =>
    requireStep(o && id === o.winner, "Chỉ người thắng được thực hiện.");
  function finish() {
    requireStep(l && ["open", "paused"].includes(l.status));
    l.status = "ended";
    const top = s.bids.at(-1);
    if (top)
      s.order = {
        winner: top.actor,
        amount: top.amount,
        due: Math.min(l.end, s.minute) + 30,
        status: "unpaid",
      };
  }
  requireStep(s.log.length < 300, "Hết dung lượng phiên thử. Tạo phiên mới.");
  switch (e.type) {
    case "start":
      requireStep(!s.log.length);
      s.tag = e.tag;
      s.on = true;
      s.donations = e.donations;
      break;
    case "advance":
      requireStep(s.log.length);
      s.minute += e.minutes;
      if (l && s.minute >= l.end && ["open", "paused"].includes(l.status))
        finish();
      if (s.minute >= 120) s.on = false;
      if (s.order?.status === "unpaid" && s.minute >= s.order.due)
        s.order.status = "expired";
      break;
    case "lot":
      requireStep(
        live && !l && e.minutes + s.minute <= 120,
        "Cần phiên đang phát, thời hạn trong phiên và chưa có lô.",
      );
      s.lot = { ...e, end: s.minute + e.minutes, status: "submitted" };
      break;
    case "control":
      if (e.action === "stop" || e.action === "revoke") {
        requireStep(s.on || (e.action === "revoke" && s.tag));
        s.on = false;
        if (e.action === "revoke") s.tag = undefined;
        if (l && !["ended", "cancelled"].includes(l.status))
          l.status = "cancelled";
        break;
      }
      requireStep(live && l);
      if (e.action === "end") {
        finish();
        break;
      }
      if (e.action === "cancel") {
        requireStep(!["ended", "cancelled"].includes(l.status));
        l.status = "cancelled";
        break;
      }
      requireStep(
        l.end > s.minute &&
          l.status ===
            { open: "submitted", pause: "open", resume: "paused" }[e.action],
      );
      l.status = e.action === "pause" ? "paused" : "open";
      break;
    case "bid": {
      requireStep(
        live && l?.status === "open" && s.minute < l.end,
        "Lô chưa mở hoặc đã hết hạn.",
      );
      const min = s.bids.length ? s.bids.at(-1)!.amount + l.step : l.opening;
      requireStep(
        e.amount >= min,
        "Giá tối thiểu là " + min.toLocaleString("vi-VN") + " đồng.",
      );
      s.bids.push({ actor: e.actor, amount: e.amount, at: s.minute });
      break;
    }
    case "chat":
      requireStep(live);
      s.chat.push({
        actor: e.actor,
        body: e.body,
        at: s.minute,
        hidden: false,
      });
      break;
    case "moderate": {
      const m = s.chat[e.index];
      requireStep(m);
      m.hidden = !m.hidden;
      m.reason = e.reason;
      break;
    }
    case "donate":
      requireStep(
        live && s.donations && !s.donate,
        "Cần phiên còn quyền nhận hỗ trợ và chưa có giao dịch thử.",
      );
      s.donate = { actor: e.actor, amount: e.amount, status: "pending" };
      break;
    case "pay":
      winner(e.actor);
      requireStep(o?.status === "unpaid" && s.minute < o.due && !s.auction);
      s.auction = { amount: o.amount, actor: o.winner, status: "pending" };
      break;
    case "callback": {
      const tx = s[e.source];
      requireStep(tx && ["pending", "exception"].includes(tx.status));
      requireStep(
        !s.callbacks.some((c) => c.key === e.key),
        "Mã callback đã dùng.",
      );
      const ok =
        tx.amount === e.amount &&
        (e.source === "auction"
          ? o?.status === "unpaid" && s.minute < o.due
          : !!s.tag);
      s.callbacks.push({ source: e.source, amount: e.amount, key: e.key, ok });
      tx.status = ok ? "confirmed" : "exception";
      if (ok && o && e.source === "auction") o.status = "paid";
      break;
    }
    case "match": {
      const t = s[e.source];
      requireStep(t?.status === "confirmed");
      t.status = "matched";
      break;
    }
    case "refund": {
      const t = s[e.source];
      requireStep(t && ["confirmed", "matched"].includes(t.status));
      if (e.source === "auction") {
        requireStep(o && ["disputed", "cancelled"].includes(o.status));
        o.status = "refunded";
      } else requireStep(!s.payout);
      t.status = "refunded";
      t.reason = e.reason;
      break;
    }
    case "ship":
      requireStep(o?.status === "paid");
      o.status = "shipping";
      o.tracking = e.tracking;
      break;
    case "receive":
      winner(e.actor);
      requireStep(o?.status === "shipping");
      o.status = "delivered";
      break;
    case "complain":
      winner(e.actor);
      requireStep(o && ["paid", "shipping", "delivered"].includes(o.status));
      o.before = o.status;
      o.status = "disputed";
      o.reason = e.reason;
      break;
    case "order":
      requireStep(o);
      if (e.action === "complete") {
        requireStep(
          o.status === "delivered" && s.auction?.status === "matched",
        );
        o.status = "completed";
      }
      if (e.action === "cancel") {
        requireStep(["expired", "unpaid", "disputed"].includes(o.status));
        o.status = "cancelled";
      }
      if (e.action === "flag") {
        requireStep(["paid", "shipping", "delivered"].includes(o.status));
        o.before = o.status;
        o.status = "disputed";
      }
      if (e.action === "resolve") {
        requireStep(o.status === "disputed" && o.before);
        o.status = o.before;
      }
      o.reason = e.reason;
      break;
    case "payout":
      requireStep(s.donate?.status === "matched" && s.tag && !s.payout);
      s.payout = "approved";
      break;
    case "record":
      requireStep(
        s.payout === "approved" && s.tag && s.donate?.status === "matched",
      );
      s.receipt = e.receipt;
      s.payout = "paid";
      break;
  }
  s.log.push({ type: e.type, at: s.minute });
  return s;
}
