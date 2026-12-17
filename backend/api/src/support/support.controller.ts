import { shopKey } from "../common/demo-shop";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { z } from "zod";
import { actor } from "../auth/demo";
import { Database } from "../database/database";
import { parse } from "../common/validation";

const text = z.string().trim().min(1).max(5000);

const upload = z.object({
  filename: z.string().trim().min(1).max(200),
  content: z.string().max(7_000_000),
});
function attachmentData(input: z.infer<typeof upload>) {
  const match =
    /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/.exec(
      input.content,
    );
  if (!match)
    throw new BadRequestException("Choose a JPEG, PNG, WebP or PDF file");
  const bytes = Buffer.from(match[2], "base64");
  const valid =
    (match[1] === "image/jpeg" &&
      bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) ||
    (match[1] === "image/png" &&
      bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
    (match[1] === "image/webp" &&
      bytes.subarray(0, 4).toString() === "RIFF" &&
      bytes.subarray(8, 12).toString() === "WEBP") ||
    (match[1] === "application/pdf" &&
      bytes.subarray(0, 5).toString() === "%PDF-");
  if (!valid || bytes.length > 5_000_000)
    throw new BadRequestException("Invalid file or file exceeds 5 MB");

  return {
    bytes,
    mime: match[1],
    name: input.filename.replace(/[\x00-\x1f\x7f/\\]/g, "_"),
  };
}
@Controller()
export class SupportController {
  constructor(@Inject(Database) private readonly database: Database) {}

  @Post("demo-order-references")
  async registerOrder(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["buyer"]);
    const data = parse(
      z.object({
        id: z.string().regex(/^EN-[A-F0-9]{8}$/),
        shops: z.array(z.string().trim().min(1).max(120)).min(1).max(100),
      }),
      body,
    );
    const shops = await Promise.all(
      data.shops.map((name) => shopKey(this.database.pool, name)),
    );
    await this.database.pool.query(
      "INSERT INTO demo_order_references (buyer_id,order_id,shops) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
      [user.id, data.id, JSON.stringify(shops)],
    );
    return { id: data.id };
  }

  private async order(buyer: string, id: string, shop?: string) {
    const result = await this.database.pool.query(
      "SELECT shops FROM demo_order_references WHERE buyer_id=$1 AND order_id=$2",
      [buyer, id],
    );
    if (!result.rowCount || (shop && !result.rows[0].shops.includes(shop)))
      throw new NotFoundException();
  }

  @Post("conversations")
  async open(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["buyer"]);
    const data = parse(
      z.object({ shopId: z.string().trim().min(1).max(120) }),
      body,
    );
    const sellerId =
      (await shopKey(this.database.pool, data.shopId)) === "demo-seller"
        ? "demo-seller"
        : null;
    if (sellerId) {
      const existing = await this.database.pool.query(
        "SELECT * FROM conversation_threads WHERE buyer_id=$1 AND seller_id=$2 ORDER BY created_at LIMIT 1",
        [user.id, sellerId],
      );
      if (existing.rowCount) return existing.rows[0];
    }
    const result = await this.database.pool.query(
      "INSERT INTO conversation_threads (id,buyer_id,shop_id,seller_id) VALUES ($1,$2,$3,$4) ON CONFLICT (buyer_id,shop_id) DO UPDATE SET buyer_id=EXCLUDED.buyer_id RETURNING *",
      [randomUUID(), user.id, sellerId || data.shopId, sellerId],
    );
    return result.rows[0];
  }

  @Get("conversations")
  async conversations(@Req() req: Request) {
    const user = actor(req, ["buyer", "seller"]);
    const result = await this.database.pool.query(
      "SELECT t.*,COALESCE(p.published->>'name',t.shop_id) AS display_name FROM conversation_threads t LEFT JOIN shop_profiles p ON p.seller_id=t.seller_id WHERE t.buyer_id=$1 OR t.seller_id=$1 ORDER BY t.created_at DESC",
      [user.id],
    );
    return result.rows;
  }

  private async thread(id: string, userId: string) {
    const result = await this.database.pool.query(
      "SELECT * FROM conversation_threads WHERE id=$1 AND (buyer_id=$2 OR seller_id=$2)",
      [id, userId],
    );
    if (!result.rowCount) throw new NotFoundException();
    return result.rows[0];
  }

  @Get("conversations/:id/messages")
  async messages(@Req() req: Request, @Param("id") id: string) {
    const user = actor(req, ["buyer", "seller"]);
    await this.thread(id, user.id);
    return (
      await this.database.pool.query(
        "SELECT * FROM conversation_messages WHERE thread_id=$1 ORDER BY created_at,id",
        [id],
      )
    ).rows;
  }

  @Post("conversations/:id/messages")
  async send(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const user = actor(req, ["buyer", "seller"]);
    const data = parse(
      z.object({
        id: z.string().uuid(),
        body: text,
        context: z
          .object({
            type: z.enum(["product", "order"]),
            id: z.string().max(100),
          })
          .optional(),
      }),
      body,
    );
    const thread = await this.thread(id, user.id);
    if (data.context?.type === "order")
      await this.order(user.id, data.context.id, thread.shop_id);
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const previous = await client.query(
        "SELECT * FROM conversation_messages WHERE id=$1",
        [data.id],
      );
      if (previous.rowCount) {
        const item = previous.rows[0];
        if (
          item.thread_id !== id ||
          item.sender_id !== user.id ||
          item.body !== data.body ||
          item.context?.type !== data.context?.type ||
          item.context?.id !== data.context?.id
        )
          throw new NotFoundException();
        await client.query("COMMIT");
        return item;
      }
      const result = await client.query(
        "INSERT INTO conversation_messages (id,thread_id,sender_id,body,context) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING RETURNING *",
        [
          data.id,
          id,
          user.id,
          data.body,
          data.context ? JSON.stringify(data.context) : null,
        ],
      );
      if (result.rowCount) {
        const recipient =
          user.id === thread.buyer_id ? thread.seller_id : thread.buyer_id;
        if (recipient)
          await client.query(
            "INSERT INTO notifications (id,user_id,title,target) VALUES ($1,$2,$3,$4)",
            [
              randomUUID(),
              recipient,
              "Bạn có tin nhắn mới",
              "/messages?thread=" + id,
            ],
          );
        await client.query("COMMIT");
        return result.rows[0];
      }
      const existing = await client.query(
        "SELECT * FROM conversation_messages WHERE id=$1 AND thread_id=$2 AND sender_id=$3 AND body=$4",
        [data.id, id, user.id, data.body],
      );
      if (
        !existing.rowCount ||
        existing.rows[0].context?.type !== data.context?.type ||
        existing.rows[0].context?.id !== data.context?.id
      )
        throw new NotFoundException();
      await client.query("COMMIT");
      return existing.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  @Get("tickets")
  async tickets(@Req() req: Request) {
    const user = actor(req);
    return (
      await this.database.pool.query(
        "SELECT * FROM support_tickets WHERE owner_id=$1 OR assignee_id=$1 ORDER BY updated_at DESC",
        [user.id],
      )
    ).rows;
  }

  @Post("tickets")
  async createTicket(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["buyer", "seller"]);
    const data = parse(
      z.object({
        attachment: upload.optional(),
        topic: z.string().trim().min(1).max(100),
        body: text,
        context: z
          .object({
            type: z.enum(["draft", "order"]),
            id: z.string().trim().min(1).max(120),
            step: z.string().trim().max(100).optional(),
          })
          .optional(),
      }),
      body,
    );
    const attachment = data.attachment && attachmentData(data.attachment);
    if (data.context?.type === "order")
      await this.order(user.id, data.context.id);
    if (data.context?.type === "draft") {
      if (!data.context.step) throw new BadRequestException("Hãy chọn bước cần hỗ trợ.");
      if (user.role !== "seller") throw new NotFoundException();
      const draft = await this.database.pool.query(
        "SELECT id FROM product_drafts WHERE id=$1 AND seller_id=$2",
        [data.context.id, user.id],
      );
      if (!draft.rowCount) throw new NotFoundException();
    }
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const ticket = await client.query(
        "INSERT INTO support_tickets (id,owner_id,assignee_id,topic,status,context) VALUES ($1,$2,'demo-reviewer',$3,'received',$4) RETURNING *",
        [
          randomUUID(),
          user.id,
          data.topic,
          data.context ? JSON.stringify(data.context) : null,
        ],
      );
      if (attachment)
        await client.query(
          "INSERT INTO support_attachments (id,ticket_id,sender_id,filename,content_type,bytes) VALUES ($1,$2,$3,$4,$5,$6)",
          [
            randomUUID(),
            ticket.rows[0].id,
            user.id,
            attachment.name,
            attachment.mime,
            attachment.bytes,
          ],
        );
      await client.query(
        "INSERT INTO support_messages (id,ticket_id,sender_id,body) VALUES ($1,$2,$3,$4)",
        [randomUUID(), ticket.rows[0].id, user.id, data.body],
      );
      await client.query(
        "INSERT INTO support_events (id,ticket_id,actor_id,status) VALUES ($1,$2,$3,'received')",
        [randomUUID(), ticket.rows[0].id, user.id],
      );
      await client.query(
        "INSERT INTO notifications (id,user_id,title,target) VALUES ($1,'demo-reviewer',$2,$3)",
        [
          randomUUID(),
          "Có yêu cầu hỗ trợ mới",
          "/support?ticket=" + ticket.rows[0].id,
        ],
      );
      await client.query("COMMIT");
      return ticket.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  private async ticket(id: string, userId: string) {
    const result = await this.database.pool.query(
      "SELECT * FROM support_tickets WHERE id=$1 AND (owner_id=$2 OR assignee_id=$2)",
      [id, userId],
    );
    if (!result.rowCount) throw new NotFoundException();
    return result.rows[0];
  }

  @Get("tickets/:id/messages")
  async ticketMessages(@Req() req: Request, @Param("id") id: string) {
    const user = actor(req);
    await this.ticket(id, user.id);
    return (
      await this.database.pool.query(
        "SELECT * FROM support_messages WHERE ticket_id=$1 ORDER BY created_at,id",
        [id],
      )
    ).rows;
  }

  @Get("tickets/:id/events")
  async ticketEvents(@Req() req: Request, @Param("id") id: string) {
    const user = actor(req);
    await this.ticket(id, user.id);
    return (
      await this.database.pool.query(
        "SELECT * FROM support_events WHERE ticket_id=$1 ORDER BY created_at,id",
        [id],
      )
    ).rows;
  }

  @Get("tickets/:id/attachments")
  async attachments(@Req() req: Request, @Param("id") id: string) {
    const user = actor(req);
    await this.ticket(id, user.id);
    return (
      await this.database.pool.query(
        "SELECT id,filename,content_type,created_at FROM support_attachments WHERE ticket_id=$1 ORDER BY created_at,id",
        [id],
      )
    ).rows;
  }

  @Post("tickets/:id/attachments")
  async attach(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const user = actor(req);
    await this.ticket(id, user.id);
    const input = parse(upload, body);
    const { bytes, mime, name } = attachmentData(input);
    const result = await this.database.pool.query(
      "INSERT INTO support_attachments (id,ticket_id,sender_id,filename,content_type,bytes) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,filename,content_type,created_at",
      [randomUUID(), id, user.id, name, mime, bytes],
    );
    return result.rows[0];
  }

  @Get("tickets/:id/attachments/:attachmentId")
  async download(
    @Req() req: Request,
    @Param("id") id: string,
    @Param("attachmentId") attachmentId: string,
    @Res() response: Response,
  ) {
    const user = actor(req);
    await this.ticket(id, user.id);
    const result = await this.database.pool.query(
      "SELECT content_type,bytes FROM support_attachments WHERE id=$1 AND ticket_id=$2",
      [attachmentId, id],
    );
    if (!result.rowCount) throw new NotFoundException();
    response.setHeader("Content-Type", result.rows[0].content_type);
    response.setHeader("Content-Disposition", "attachment");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cache-Control", "no-store");
    response.send(result.rows[0].bytes);
  }

  @Post("tickets/:id/messages")
  async reply(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const user = actor(req);
    const data = parse(z.object({ body: text }), body);
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const locked = await client.query(
        "SELECT * FROM support_tickets WHERE id=$1 AND (owner_id=$2 OR assignee_id=$2) FOR UPDATE",
        [id, user.id],
      );
      if (!locked.rowCount) throw new NotFoundException();
      const ticket = locked.rows[0];
      const message = await client.query(
        "INSERT INTO support_messages (id,ticket_id,sender_id,body) VALUES ($1,$2,$3,$4) RETURNING *",
        [randomUUID(), id, user.id, data.body],
      );
      await client.query(
        "UPDATE support_tickets SET status=CASE WHEN owner_id=$1 AND status='resolved' THEN 'received' ELSE status END,updated_at=now() WHERE id=$2",
        [user.id, ticket.id],
      );
      if (user.id === ticket.owner_id && ticket.status === "resolved")
        await client.query(
          "INSERT INTO support_events (id,ticket_id,actor_id,status) VALUES ($1,$2,$3,'received')",
          [randomUUID(), ticket.id, user.id],
        );
      const recipient =
        user.id === ticket.owner_id ? ticket.assignee_id : ticket.owner_id;
      if (recipient)
        await client.query(
          "INSERT INTO notifications (id,user_id,title,target) VALUES ($1,$2,$3,$4)",
          [
            randomUUID(),
            recipient,
            "Yêu cầu hỗ trợ có phản hồi mới",
            "/support?ticket=" + id,
          ],
        );
      await client.query("COMMIT");
      return message.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  @Patch("tickets/:id")
  async updateTicket(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const user = actor(req, ["reviewer"]);
    await this.ticket(id, user.id);
    const data = parse(
      z.object({
        status: z.enum([
          "received",
          "in_progress",
          "waiting_customer",
          "resolved",
        ]),
      }),
      body,
    );
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const current = await client.query(
        "SELECT * FROM support_tickets WHERE id=$1 AND assignee_id=$2 FOR UPDATE",
        [id, user.id],
      );
      if (!current.rowCount) throw new NotFoundException();
      if (current.rows[0].status === data.status) {
        await client.query("COMMIT");
        return current.rows[0];
      }
      const result = await client.query(
        "UPDATE support_tickets SET status=$1,updated_at=now() WHERE id=$2 RETURNING *",
        [data.status, id],
      );
      await client.query(
        "INSERT INTO support_events (id,ticket_id,actor_id,status) VALUES ($1,$2,$3,$4)",
        [randomUUID(), id, user.id, data.status],
      );
      await client.query(
        "INSERT INTO notifications (id,user_id,title,target) VALUES ($1,$2,$3,$4)",
        [
          randomUUID(),
          result.rows[0].owner_id,
          "Yêu cầu hỗ trợ · " +
            {
              received: "Đã tiếp nhận",
              in_progress: "Đang xử lý",
              waiting_customer: "Chờ bổ sung",
              resolved: "Đã giải quyết",
            }[data.status],
          "/support?ticket=" + id,
        ],
      );
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
