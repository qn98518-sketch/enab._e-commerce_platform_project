// Port of vu-lam ticket workflow; no browser order references or demo roles.
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { z } from "zod";
import { ticketInput, ticketReply } from "@enab/shared/workspace";
import { validate } from "../account";
import { WorkspaceContext, type Client } from "./context";
import { WorkspaceFiles } from "./files";
const statusOut: Record<string, string> = {
  open: "received",
  processing: "in_progress",
  needs_info: "waiting_customer",
  closed: "resolved",
};
const statusIn: Record<string, string> = {
  received: "open",
  in_progress: "processing",
  waiting_customer: "needs_info",
  resolved: "closed",
};
const dto = (r: Record<string, any>) => ({
  id: r.id,
  topic: r.topic,
  status: statusOut[r.status],
  created_at: r.created_at,
  owner_id: r.requester_id,
  assignee_id: r.assigned_to,
  revision: r.revision,
  context: r.workspace_context,
});
export class WorkspaceSupport {
  private files: WorkspaceFiles;
  constructor(private ctx: WorkspaceContext) {
    this.files = new WorkspaceFiles(ctx);
  }
  async ticket(c: Client, actor: string, raw: unknown, lock = false) {
    const id = this.ctx.id(raw),
      staff = await this.ctx.permission(c, actor, "support.manage");
    const row = (
      await c.query(
        `SELECT * FROM enab.ticket WHERE id=$1 AND (requester_id=$2 OR ($3 AND (assigned_to IS NULL OR assigned_to=$2))) AND workspace_managed=true ${lock ? "FOR UPDATE" : ""}`,
        [id, actor, staff],
      )
    ).rows[0];
    if (!row)
      throw new NotFoundException("Không tìm thấy yêu cầu hỗ trợ của bạn.");
    return row;
  }
  list(actor: string, queue = false) {
    return this.ctx.tx(actor, async (c) => {
      if (queue) await this.ctx.require(c, actor, "support.manage");
      return (
        await c.query(
          `SELECT * FROM enab.ticket WHERE workspace_managed=true AND ${queue ? "(assigned_to IS NULL OR assigned_to=$1)" : "requester_id=$1"} ORDER BY updated_at DESC,id LIMIT 100`,
          [actor],
        )
      ).rows.map(dto);
    });
  }
  orders(actor: string) {
    return this.ctx.tx(
      actor,
      async (c) =>
        (
          await c.query(
            "SELECT o.id,jsonb_build_array(jsonb_build_object('shop',o.shop_name_snapshot,'shopId',o.shop_id)) AS items FROM enab.sales_order o WHERE o.buyer_id=$1 ORDER BY o.created_at DESC LIMIT 100",
            [actor],
          )
        ).rows,
    );
  }
  create(actor: string, raw: unknown) {
    const d = validate(ticketInput, raw),
      fingerprint = createHash("sha256")
        .update(JSON.stringify({ ...d, requestKey: undefined }))
        .digest("hex");
    return this.ctx.tx(actor, async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        actor + ":ticket:" + d.requestKey,
      ]);
      const previous = (
        await c.query(
          "SELECT * FROM enab.ticket WHERE requester_id=$1 AND request_key=$2 AND workspace_managed=true",
          [actor, d.requestKey],
        )
      ).rows[0];
      if (previous) {
        if (previous.request_hash !== fingerprint)
          throw new ConflictException("Mã yêu cầu đã dùng cho nội dung khác.");
        return dto(previous);
      }
      if (
        d.context?.type === "order" &&
        !(
          await c.query(
            "SELECT id FROM enab.sales_order WHERE id=$1 AND (buyer_id=$2 OR enab.has_permission($2,'order.fulfill',shop_id))",
            [d.context.id, actor],
          )
        ).rowCount
      )
        throw new NotFoundException(
          "Không tìm thấy đơn hàng được phép liên kết.",
        );
      let listingId: string | null = null;
      if (d.context?.type === "draft") {
        const row = (
          await c.query(
            "SELECT l.id FROM enab.listing l JOIN enab.product p ON p.id=l.product_id WHERE (p.id=$1 OR l.id=$1) AND enab.has_permission($2,'catalog.edit',p.shop_id) ORDER BY l.version DESC LIMIT 1",
            [d.context.id, actor],
          )
        ).rows[0];
        if (!row)
          throw new NotFoundException(
            "Không tìm thấy bản nháp được phép liên kết.",
          );
        listingId = row.id;
      }
      const t = (
        await c.query(
          "INSERT INTO enab.ticket(requester_id,topic,detail,order_id,listing_id,status,workspace_managed,workspace_context,request_key,request_hash) VALUES($1,$2,$3,$4,$5,'open',true,$6,$7,$8) RETURNING *",
          [
            actor,
            d.topic,
            d.body,
            d.context?.type === "order" ? d.context.id : null,
            listingId,
            JSON.stringify(d.context ?? null),
            d.requestKey,
            fingerprint,
          ],
        )
      ).rows[0];
      await c.query(
        "INSERT INTO enab.ticket_reply(ticket_id,author_id,body,request_key) VALUES($1,$2,$3,$4)",
        [t.id, actor, d.body, d.requestKey],
      );
      if (d.attachment)
        await this.files.insert(c, actor, "ticket", t.id, d.attachment);
      await this.ctx.audit(
        c,
        actor,
        "ticket",
        t.id,
        "workspace.ticket.received",
        { status: "received" },
      );
      await this.ctx.notify(c, actor, "workspace-ticket-open:" + t.id, {
        kind: "workspace",
        title: "Đã tiếp nhận yêu cầu hỗ trợ",
        body: "Mã phiếu " + t.id,
        ticketId: t.id,
      });
      return dto(t);
    });
  }
  messages(actor: string, id: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const t = await this.ticket(c, actor, id);
      return (
        await c.query(
          "SELECT id,author_id AS sender_id,body,created_at FROM enab.ticket_reply WHERE ticket_id=$1 ORDER BY created_at,id LIMIT 300",
          [t.id],
        )
      ).rows;
    });
  }
  events(actor: string, id: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const t = await this.ticket(c, actor, id);
      return (await this.ctx.events(c, "ticket", t.id)).map((e) => ({
        ...e,
        status: e.details.status,
      }));
    });
  }
  attachments(actor: string, id: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const t = await this.ticket(c, actor, id);
      return (
        await c.query(
          "SELECT id,file_name AS filename FROM enab.workspace_file WHERE purpose='ticket' AND target_id=$1 ORDER BY created_at,id",
          [t.id],
        )
      ).rows;
    });
  }
  reply(actor: string, id: unknown, raw: unknown) {
    const d = validate(ticketReply, raw);
    return this.ctx.tx(actor, async (c) => {
      const t = await this.ticket(c, actor, id, true);
      const prev = (
        await c.query(
          "SELECT id,author_id AS sender_id,body,created_at FROM enab.ticket_reply WHERE ticket_id=$1 AND author_id=$2 AND request_key=$3",
          [t.id, actor, d.requestKey],
        )
      ).rows[0];
      if (prev) {
        if (prev.body !== d.body)
          throw new ConflictException("Mã gửi đã dùng cho nội dung khác.");
        return prev;
      }
      const row = (
        await c.query(
          "INSERT INTO enab.ticket_reply(ticket_id,author_id,body,request_key) VALUES($1,$2,$3,$4) RETURNING id,author_id AS sender_id,body,created_at",
          [t.id, actor, d.body, d.requestKey],
        )
      ).rows[0];
      if (t.requester_id === actor && t.status === "closed") {
        await c.query(
          "UPDATE enab.ticket SET status='open',resolved_at=NULL,revision=revision+1 WHERE id=$1",
          [t.id],
        );
        await this.ctx.audit(
          c,
          actor,
          "ticket",
          t.id,
          "workspace.ticket.reopened",
          { status: "received" },
        );
      }
      if (t.requester_id !== actor)
        await this.ctx.notify(
          c,
          t.requester_id,
          "workspace-ticket-reply:" + row.id,
          {
            kind: "workspace",
            title: "Yêu cầu hỗ trợ có phản hồi mới",
            body: "Mở phiếu để xem phản hồi.",
            ticketId: t.id,
          },
        );
      return row;
    });
  }
  status(actor: string, id: unknown, raw: unknown) {
    const d = validate(
      z
        .object({
          status: z.enum([
            "received",
            "in_progress",
            "waiting_customer",
            "resolved",
          ]),
          revision: z.number().int().positive(),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "support.manage");
      const t = await this.ticket(c, actor, id, true);
      if (t.requester_id === actor)
        throw new ForbiddenException(
          "Không được tự xử lý trạng thái phiếu hỗ trợ của chính mình.",
        );
      if (t.assigned_to && t.assigned_to !== actor)
        throw new ForbiddenException("Phiếu đã được phân công cho người khác.");
      if (t.revision !== d.revision)
        throw new ConflictException(
          "Phiếu đã thay đổi. Tải lại trước khi cập nhật.",
        );
      if (t.status === statusIn[d.status]) return dto(t);
      const r = (
        await c.query(
          "UPDATE enab.ticket SET status=$2,assigned_to=coalesce(assigned_to,$3),revision=revision+1,resolved_at=CASE WHEN $2='closed' THEN clock_timestamp() ELSE NULL END WHERE id=$1 RETURNING *",
          [t.id, statusIn[d.status], actor],
        )
      ).rows[0];
      await this.ctx.audit(
        c,
        actor,
        "ticket",
        t.id,
        "workspace.ticket.status",
        { status: d.status },
      );
      await this.ctx.notify(
        c,
        t.requester_id,
        "workspace-ticket-status:" + t.id + ":" + r.revision,
        {
          kind: "workspace",
          title: "Yêu cầu hỗ trợ cập nhật trạng thái",
          body: d.status,
          ticketId: t.id,
        },
      );
      return dto(r);
    });
  }
}
