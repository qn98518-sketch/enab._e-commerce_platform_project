import { z } from "zod";

export const inboxId = z.uuid();
export const inboxErrorCode = z.enum([
  "INBOX_OWN_SHOP",
  "INBOX_SHOP_UNAVAILABLE",
]);
export type InboxErrorCode = z.infer<typeof inboxErrorCode>;
export const conversationInput = z
  .object({
    shopId: inboxId,
    skuId: inboxId.optional(),
    orderId: inboxId.optional(),
  })
  .strict();
export const messageInput = z
  .object({
    clientKey: inboxId,
    body: z
      .string()
      .trim()
      .min(1)
      .max(1200)
      .refine(
        (s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s),
        "Nội dung có ký tự không hợp lệ.",
      ),
  })
  .strict();
export const readInput = z
  .object({
    throughSequence: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  })
  .strict();
export const noticeReadInput = z
  .object({ through: z.iso.datetime({ offset: true }) })
  .strict();
export const inboxPage = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).max(10000).default(0),
  })
  .strict();
export const messagePage = z
  .object({
    before: z.coerce
      .number()
      .int()
      .positive()
      .max(Number.MAX_SAFE_INTEGER)
      .optional(),
  })
  .strict();
export type Conversation = {
  id: string;
  shopId: string;
  name: string;
  avatarUrl?: string | null;
  side: "buyer" | "shop";
  skuId: string | null;
  orderId: string | null;
  productName: string | null;
  lastBody: string | null;
  lastAt: string | null;
  unread: number;
};
export type InboxMessage = {
  id: string;
  body: string;
  sentAt: string;
  sequence: number;
  mine: boolean;
  senderSide?: "buyer" | "shop";
  authoredByMe?: boolean;
  senderName?: string | null;
};
export type InboxNotice = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  readAt: string | null;
  conversationId: string | null;
  orderId?: string | null;
  sharedInviteId?: string;
  workspacePath?: string;
  seller?: boolean;
};
export type ConversationPage = { items: Conversation[]; hasMore: boolean };
export type MessageHistory = {
  conversation: Conversation;
  items: InboxMessage[];
  hasMore: boolean;
};
export type NoticePage = {
  items: InboxNotice[];
  unread: number;
  through: string;
  hasMore: boolean;
};
