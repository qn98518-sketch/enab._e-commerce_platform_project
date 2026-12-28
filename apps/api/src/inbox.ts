import {
  Body,
  ConflictException,
  ForbiddenException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  ServiceUnavailableException,
  HttpException,
} from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import {
  conversationInput,
  inboxId,
  inboxPage,
  messageInput,
  messagePage,
  noticeReadInput,
  readInput,
  type Conversation,
  type InboxMessage,
  type InboxNotice,
} from "@enab/shared/inbox";
import { createAuthGuard, type AuthRequest } from "./auth-context";
import { validate } from "./account";
import { unreadNoticeCount } from "./notification-count";
import { accountAvatarUrl } from "./account-avatar";

// All queries are scoped by the identity verified by createAuthGuard, never a
// buyer/sender/recipient supplied by the browser. Shop support is checked live.
const access = `(c.buyer_id=$1 OR enab.has_permission($1,'inbox.reply',c.shop_id))`;
const threadSelect = `SELECT c.id,c.shop_id AS "shopId",c.buyer_id,
 CASE WHEN c.buyer_id=$1 THEN s.name ELSE b.display_name END AS name,
 CASE WHEN peer.status='active' AND peer.closed_at IS NULL THEN peer.avatar_key END AS peer_avatar,
 peer.updated_at AS peer_updated_at,peer.auth_subject AS peer_subject,
 CASE WHEN c.buyer_id=$1 THEN 'buyer' ELSE 'shop' END AS side,
 c.sku_id AS "skuId",c.order_id AS "orderId",k.title AS "productName",
 m.body AS "lastBody",m.sent_at AS "lastAt",
 (SELECT count(*)::int FROM enab.message u WHERE u.conversation_id=c.id
  AND (CASE WHEN c.buyer_id=$1 THEN u.sender_id<>c.buyer_id ELSE u.sender_id=c.buyer_id END)
  AND u.sequence>CASE WHEN c.buyer_id=$1 THEN c.buyer_read_sequence ELSE c.shop_read_sequence END) AS unread
 FROM enab.conversation c JOIN enab.shop s ON s.id=c.shop_id
 JOIN enab.account b ON b.id=c.buyer_id
 JOIN enab.account peer ON peer.id=CASE WHEN c.buyer_id=$1 THEN s.owner_id ELSE c.buyer_id END
 LEFT JOIN enab.catalog k ON k.id=c.sku_id
 LEFT JOIN LATERAL (SELECT body,sent_at FROM enab.message WHERE conversation_id=c.id ORDER BY sequence DESC LIMIT 1) m ON true
 WHERE s.status='active' AND ${access}`;
type ThreadRow = Conversation & {
  buyer_id: string;
  peer_avatar?: string | null;
  peer_updated_at?: Date | string;
  peer_subject?: string;
};
// A shop is represented by its owner; staff personal avatars are never exposed as the shop.
function peerAvatar(row: ThreadRow) {
  const issuer = process.env.SUPABASE_URL?.replace(/\/$/, "") + "/auth/v1:";
  const subject = row.peer_subject?.startsWith(issuer)
    ? row.peer_subject.slice(issuer.length)
    : "";
  return accountAvatarUrl(row.peer_avatar, row.peer_updated_at, subject);
}
function thread(row: ThreadRow): Conversation {
  const {
    id,
    shopId,
    name,
    side,
    skuId,
    orderId,
    productName,
    lastBody,
    lastAt,
    unread,
  } = row;
  return {
    id,
    shopId,
    name,
    avatarUrl: peerAvatar(row),
    side,
    skuId,
    orderId,
    productName,
    lastBody,
    lastAt,
    unread,
  };
}
function sequence(value: unknown) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0)
    throw new ServiceUnavailableException(
      "Dữ liệu tin nhắn vượt giới hạn hỗ trợ.",
    );
  return n;
}
type MessageRow = {
  id: string;
  body: string;
  sentAt: string;
  sequence: string;
  sender_id: string;
  senderName?: string | null;
};
function message(
  row: MessageRow,
  actor: string,
  room: { buyer_id: string; side: "buyer" | "shop" },
): InboxMessage {
  const senderSide: "buyer" | "shop" =
    row.sender_id === room.buyer_id ? "buyer" : "shop";
  return {
    id: row.id,
    body: row.body,
    sentAt: row.sentAt,
    sequence: sequence(row.sequence),
    mine: senderSide === room.side,
    senderSide,
    authoredByMe: row.sender_id === actor,
    senderName:
      room.side === "shop" && senderSide === "shop"
        ? (row.senderName ?? null)
        : null,
  };
}
export function notice(row: {
  id: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}): InboxNotice {
  let title = "Thông báo",
    body = row.body,
    conversationId: string | null = null,
    orderId: string | null = null,
    seller = false;
  let sharedInviteId: string | undefined;
  let workspacePath: string | undefined;
  try {
    const data: unknown = JSON.parse(row.body);
    if (
      data &&
      typeof data === "object" &&
      "kind" in data &&
      data.kind === "message" &&
      "conversationId" in data &&
      inboxId.safeParse(data.conversationId).success
    ) {
      title = "Bạn có tin nhắn mới";
      body = "Có cập nhật trong cuộc trò chuyện của bạn.";
      conversationId = String(data.conversationId);
    } else if (
      data &&
      typeof data === "object" &&
      "kind" in data &&
      data.kind === "seller_tools"
    ) {
      const item = data as Record<string, unknown>;
      title =
        typeof item.title === "string"
          ? item.title.slice(0, 200)
          : "Cập nhật Seller Hub";
      body =
        typeof item.body === "string"
          ? item.body.slice(0, 1000)
          : "Mở để kiểm tra trạng thái.";
      if (inboxId.safeParse(item.targetId).success) {
        if (item.target === "delegation")
          workspacePath =
            "/seller?section=helper&incoming=1&invite=" + item.targetId;
        else if (item.target === "finance")
          workspacePath = "/seller?section=finance&shopId=" + item.targetId;
        else if (item.target === "order")
          workspacePath = "/seller?section=orders&order=" + item.targetId;
      }
    } else if (
      data &&
      typeof data === "object" &&
      "kind" in data &&
      data.kind === "workspace"
    ) {
      const item = data as Record<string, unknown>;
      title =
        typeof item.title === "string"
          ? item.title.slice(0, 200)
          : "Cập nhật tài khoản";
      body =
        typeof item.body === "string"
          ? item.body.slice(0, 1000)
          : "Mở để xem trạng thái hiện tại.";
      if (inboxId.safeParse(item.caseId).success)
        workspacePath = "/support?case=" + item.caseId;
      else if (inboxId.safeParse(item.contentId).success)
        workspacePath = "/content/consent?id=" + item.contentId;
      else if (inboxId.safeParse(item.ticketId).success)
        workspacePath = "/support?ticket=" + item.ticketId;
      else if (inboxId.safeParse(item.applicationId).success)
        workspacePath = "/seller?section=onboarding";
      else if (inboxId.safeParse(item.shopId).success)
        workspacePath = "/seller?section=shop&shopId=" + item.shopId;
    } else if (
      data &&
      typeof data === "object" &&
      "kind" in data &&
      data.kind === "shared_cart" &&
      "inviteId" in data &&
      inboxId.safeParse(data.inviteId).success
    ) {
      sharedInviteId = String(data.inviteId);
      const names: Record<string, string> = {
        invited: "Bạn có lời mời hỗ trợ giỏ hàng",
        handoff: "Giỏ chia sẻ đang chờ bạn rà soát",
        revoked: "Lượt hỗ trợ giỏ hàng đã được thu hồi",
        completed: "Lượt hỗ trợ giỏ hàng đã hoàn tất",
      };
      title =
        "event" in data && typeof data.event === "string"
          ? (names[data.event] ?? "Cập nhật giỏ chia sẻ")
          : "Cập nhật giỏ chia sẻ";
      body = "Mở giỏ chia sẻ để xem phạm vi và trạng thái hiện tại.";
    } else if (
      data &&
      typeof data === "object" &&
      "kind" in data &&
      data.kind === "order" &&
      "orderId" in data &&
      inboxId.safeParse(data.orderId).success &&
      "status" in data &&
      typeof data.status === "string"
    ) {
      const names: Record<string, string> = {
        created: "Đơn hàng mới",
        confirmed: "Đơn đã được xác nhận",
        processing: "Đơn đang được chuẩn bị",
        shipping: "Đơn đã bàn giao vận chuyển",
        delivered: "Đơn đã giao, chờ đối soát COD",
        completed: "Đơn đã đối soát và hoàn tất",
        cancelled: "Đơn hàng đã hủy",
      };
      orderId = String(data.orderId);
      seller = "seller" in data && data.seller === true;
      title = names[data.status] ?? "Cập nhật đơn hàng";
      body =
        "orderNumber" in data && typeof data.orderNumber === "string"
          ? "Mã đơn EN-" + data.orderNumber
          : "Có cập nhật trạng thái đơn hàng của bạn.";
    }
  } catch {
    /* Existing plain-text notifications remain readable. */
  }
  return {
    id: row.id,
    title,
    body,
    createdAt: row.createdAt,
    readAt: row.readAt,
    conversationId,
    orderId,
    seller,
    ...(sharedInviteId ? { sharedInviteId } : {}),
    ...(workspacePath ? { workspacePath } : {}),
  };
}

export class InboxService {
  constructor(private readonly pool: Pool) {}
  private async tx<T>(
    actor: string,
    work: (c: PoolClient) => Promise<T>,
  ): Promise<T> {
    const c = await this.pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SET LOCAL lock_timeout='5s'");
      await c.query("SET LOCAL statement_timeout='15s'");
      await c.query("SELECT set_config('enab.actor_id',$1,true)", [actor]);
      const active = await c.query(
        "SELECT id FROM enab.account WHERE id=$1 AND status='active'",
        [actor],
      );
      if (!active.rowCount)
        throw new NotFoundException("Tài khoản không còn hoạt động.");
      const result = await work(c);
      await c.query("COMMIT");
      return result;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => undefined);
      if (e instanceof HttpException) throw e;
      const code = (e as { code?: string }).code;
      if (code === "23505")
        throw new ConflictException(
          "Yêu cầu bị trùng. Vui lòng thử lại với cùng mã gửi.",
        );
      if (["42703", "42501", "42P01"].includes(code ?? ""))
        throw new ServiceUnavailableException(
          "Tin nhắn và thông báo chưa sẵn sàng. Vui lòng thử lại sau.",
        );
      throw e;
    } finally {
      c.release();
    }
  }
  private async room(c: PoolClient, actor: string, id: string, lock = false) {
    // Lock first, then re-check authorization under READ COMMITTED.
    if (lock)
      await c.query(
        `SELECT c.id FROM enab.conversation c JOIN enab.shop s ON s.id=c.shop_id WHERE c.id=$2 AND s.status='active' AND ${access} FOR UPDATE OF c`,
        [actor, id],
      );
    const r = await c.query<ThreadRow>(threadSelect + " AND c.id=$2", [
      actor,
      id,
    ]);
    if (!r.rows[0])
      throw new NotFoundException(
        "Không tìm thấy cuộc trò chuyện hoặc bạn không có quyền truy cập.",
      );
    return r.rows[0];
  }
  async list(actor: string, input: unknown) {
    const p = validate(inboxPage, input);
    return this.tx(actor, async (c) => {
      const r = await c.query<ThreadRow>(
        threadSelect + " ORDER BY c.updated_at DESC,c.id LIMIT $2 OFFSET $3",
        [actor, p.limit + 1, p.offset],
      );
      return {
        items: r.rows.slice(0, p.limit).map(thread),
        hasMore: r.rows.length > p.limit,
      };
    });
  }
  async open(actor: string, input: unknown) {
    const b = validate(conversationInput, input);
    return this.tx(actor, async (c) => {
      const shop = await c.query(
        "SELECT id,owner_id FROM enab.shop WHERE id=$1 AND status='active'",
        [b.shopId],
      );
      if (!shop.rowCount)
        throw new NotFoundException({
          code: "INBOX_SHOP_UNAVAILABLE",
          message: "Gian hàng không còn khả dụng để bắt đầu trao đổi.",
        });
      if (shop.rows[0].owner_id === actor)
        throw new ForbiddenException({
          code: "INBOX_OWN_SHOP",
          message:
            "Đây là gian hàng của bạn. Hãy mở hộp thư để xem và trả lời tin nhắn từ khách hàng.",
        });
      if (
        b.orderId &&
        !(
          await c.query(
            "SELECT id FROM enab.sales_order WHERE id=$1 AND buyer_id=$2 AND shop_id=$3",
            [b.orderId, actor, b.shopId],
          )
        ).rowCount
      )
        throw new NotFoundException("Không tìm thấy đơn hàng phù hợp.");
      if (
        b.skuId &&
        !(
          await c.query(
            `SELECT id FROM enab.sku WHERE id=$1 AND shop_id=$2 AND
        (EXISTS(SELECT FROM enab.catalog WHERE id=$1) OR EXISTS(SELECT FROM enab.order_item WHERE order_id=$3 AND sku_id=$1))`,
            [b.skuId, b.shopId, b.orderId ?? null],
          )
        ).rowCount
      )
        throw new NotFoundException("Không tìm thấy sản phẩm phù hợp.");
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        "inbox-open:" +
          JSON.stringify([actor, b.shopId, b.orderId ?? null, b.skuId ?? null]),
      ]);
      let id = (
        await c.query(
          `SELECT id FROM enab.conversation WHERE buyer_id=$1 AND shop_id=$2 AND order_id IS NOT DISTINCT FROM $3::uuid AND sku_id IS NOT DISTINCT FROM $4::uuid ORDER BY id LIMIT 1`,
          [actor, b.shopId, b.orderId ?? null, b.skuId ?? null],
        )
      ).rows[0]?.id as string | undefined;
      if (!id)
        id = (
          await c.query(
            "INSERT INTO enab.conversation(buyer_id,shop_id,order_id,sku_id) VALUES($1,$2,$3,$4) RETURNING id",
            [actor, b.shopId, b.orderId ?? null, b.skuId ?? null],
          )
        ).rows[0].id;
      return thread(await this.room(c, actor, id!));
    });
  }
  async history(actor: string, rawId: unknown, input: unknown) {
    const id = validate(inboxId, rawId),
      p = validate(messagePage, input);
    return this.tx(actor, async (c) => {
      const room = await this.room(c, actor, id);
      const conversation = thread(room);
      const r = await c.query<MessageRow>(
        `SELECT m.id,m.body,m.sent_at AS "sentAt",m.sequence,m.sender_id,a.display_name AS "senderName"
        FROM enab.message m LEFT JOIN enab.account a ON a.id=m.sender_id
        WHERE m.conversation_id=$1 AND ($2::bigint IS NULL OR m.sequence<$2) ORDER BY m.sequence DESC LIMIT 51`,
        [id, p.before ?? null],
      );
      return {
        conversation,
        items: r.rows
          .slice(0, 50)
          .reverse()
          .map((row) => message(row, actor, room)),
        hasMore: r.rows.length > 50,
      };
    });
  }
  async send(actor: string, rawId: unknown, input: unknown) {
    const id = validate(inboxId, rawId),
      b = validate(messageInput, input);
    return this.tx(actor, async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        "inbox-send:" + actor,
      ]);
      const room = await this.room(c, actor, id, true);
      const existing = await c.query<MessageRow & { conversation_id: string }>(
        `SELECT id,body,sent_at AS "sentAt",sequence,sender_id,conversation_id FROM enab.message WHERE sender_id=$1 AND client_key=$2`,
        [actor, b.clientKey],
      );
      if (existing.rows[0]) {
        if (
          existing.rows[0].conversation_id !== id ||
          existing.rows[0].body !== b.body
        )
          throw new ConflictException("Mã gửi đã được dùng cho nội dung khác.");
        return message(existing.rows[0], actor, room);
      }
      const count = await c.query(
        "SELECT count(*)::int AS n FROM enab.message WHERE sender_id=$1 AND sent_at>clock_timestamp()-interval '1 minute'",
        [actor],
      );
      if (count.rows[0].n >= 30)
        throw new HttpException(
          "Bạn gửi quá nhanh. Vui lòng chờ một lát.",
          429,
        );
      const next = await c.query(
        "UPDATE enab.conversation SET next_sequence=next_sequence+1,updated_at=clock_timestamp() WHERE id=$1 RETURNING next_sequence",
        [id],
      );
      const seq = sequence(next.rows[0].next_sequence);
      const r = await c.query<MessageRow>(
        `INSERT INTO enab.message(conversation_id,sender_id,client_key,body,sequence)
        VALUES($1,$2,$3,$4,$5) RETURNING id,body,sent_at AS "sentAt",sequence,sender_id`,
        [id, actor, b.clientKey, b.body, seq],
      );
      // Notification + message commit atomically. No email job or fake order event.
      await c.query(
        `INSERT INTO enab.notification(recipient_id,event_key,body,created_at)
        SELECT a.id,$1,$2,clock_timestamp() FROM enab.account a WHERE a.status='active' AND a.id<>$3 AND
        (CASE WHEN $4::boolean THEN (a.id=(SELECT owner_id FROM enab.shop WHERE id=$5)
          OR EXISTS(SELECT FROM enab.shop_role sr WHERE sr.user_id=a.id AND sr.shop_id=$5 AND sr.role='support'
           AND enab.has_permission(a.id,'inbox.reply',$5))) ELSE a.id=$6 END)
        AND enab.can_send_account_notification(a.id,'messages','in_app') ON CONFLICT(recipient_id,event_key) DO NOTHING`,
        [
          "message:" + r.rows[0].id,
          JSON.stringify({ kind: "message", conversationId: id }),
          actor,
          room.side === "buyer",
          room.shopId,
          room.buyer_id,
        ],
      );
      return message(r.rows[0], actor, room);
    });
  }
  async read(actor: string, rawId: unknown, input: unknown) {
    const id = validate(inboxId, rawId),
      b = validate(readInput, input);
    return this.tx(actor, async (c) => {
      const room = await this.room(c, actor, id, true);
      const column =
        room.side === "buyer" ? "buyer_read_sequence" : "shop_read_sequence";
      // A snapshot cursor cannot acknowledge messages committed after that snapshot.
      await c.query(
        `UPDATE enab.conversation SET ${column}=greatest(${column},least(next_sequence,$2)) WHERE id=$1`,
        [id, b.throughSequence],
      );
      await c.query(
        `UPDATE enab.notification n SET read_at=coalesce(n.read_at,clock_timestamp())
        WHERE n.recipient_id=$1 AND n.read_at IS NULL AND EXISTS(SELECT FROM enab.message m
          WHERE m.conversation_id=$2 AND m.sequence<=$3 AND n.event_key='message:'||m.id::text)`,
        [actor, id, b.throughSequence],
      );
      return { ok: true };
    });
  }
  async unread(actor: string) {
    return this.tx(actor, async (c) => ({
      unread: await unreadNoticeCount(c, actor),
    }));
  }
  async notices(actor: string, input: unknown) {
    const p = validate(inboxPage, input);
    return this.tx(actor, async (c) => {
      await c.query("SELECT enab.dispatch_order_notifications(10)");
      const snapshot = String(
        (
          await c.query(
            `SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS through`,
          )
        ).rows[0].through,
      );
      const r = await c.query(
        `SELECT id,body,created_at AS "createdAt",read_at AS "readAt" FROM enab.notification WHERE recipient_id=$1 AND created_at<=$4::timestamptz ORDER BY created_at DESC,id DESC LIMIT $2 OFFSET $3`,
        [actor, p.limit + 1, p.offset, snapshot],
      );
      const unread = await unreadNoticeCount(c, actor, snapshot);
      return {
        items: r.rows.slice(0, p.limit).map(notice),
        hasMore: r.rows.length > p.limit,
        unread,
        through: snapshot,
      };
    });
  }
  async readNotice(actor: string, rawId: unknown) {
    const id = validate(inboxId, rawId);
    return this.tx(actor, async (c) => {
      const r = await c.query(
        "UPDATE enab.notification SET read_at=coalesce(read_at,clock_timestamp()) WHERE id=$1 AND recipient_id=$2 RETURNING id",
        [id, actor],
      );
      if (!r.rowCount) throw new NotFoundException("Không tìm thấy thông báo.");
      return { ok: true };
    });
  }
  async readNotices(actor: string, input: unknown) {
    const b = validate(noticeReadInput, input);
    return this.tx(actor, async (c) => {
      await c.query(
        "UPDATE enab.notification SET read_at=clock_timestamp() WHERE recipient_id=$1 AND read_at IS NULL AND created_at<=least($2::timestamptz,clock_timestamp())",
        [actor, b.through],
      );
      return { ok: true };
    });
  }
}
export function inboxController(pool: Pool) {
  const service = new InboxService(pool);
  @Controller("inbox")
  @UseGuards(createAuthGuard(pool))
  class InboxController {
    @Get("conversations") list(@Req() r: AuthRequest, @Query() q: unknown) {
      return service.list(r.auth.id, q);
    }
    @Post("conversations") open(@Req() r: AuthRequest, @Body() b: unknown) {
      return service.open(r.auth.id, b);
    }
    @Get("conversations/:id/messages") history(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Query() q: unknown,
    ) {
      return service.history(r.auth.id, id, q);
    }
    @Post("conversations/:id/messages") send(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.send(r.auth.id, id, b);
    }
    @Patch("conversations/:id/read") read(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.read(r.auth.id, id, b);
    }
    @Get("notifications/unread") unread(@Req() r: AuthRequest) {
      return service.unread(r.auth.id);
    }
    @Get("notifications") notices(@Req() r: AuthRequest, @Query() q: unknown) {
      return service.notices(r.auth.id, q);
    }
    @Patch("notifications/read") readAll(
      @Req() r: AuthRequest,
      @Body() b: unknown,
    ) {
      return service.readNotices(r.auth.id, b);
    }
    @Patch("notifications/:id/read") readNotice(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return service.readNotice(r.auth.id, id);
    }
  }
  return InboxController;
}
