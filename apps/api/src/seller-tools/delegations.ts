// Selective adaptation of Cuog SharedGrants/SharedDrafts onto the current versioned workspace.
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  delegationInvite,
  delegationSave,
  delegationReason,
} from "@enab/shared/seller-tools";
import { validate } from "../account";
import { WorkspaceContext, type Client } from "../workspace/context";
import { WorkspaceProducts } from "../workspace/products";
import { WorkspaceFiles } from "../workspace/files";
import { revision, evidenceFile } from "@enab/shared/workspace";
type Row = Record<string, any>;
const join = `SELECT g.*,p.id AS product_id,p.workspace_revision,s.id AS shop_id,s.name AS shop_name,s.owner_id,l.status AS listing_status,l.title,l.draft_data,l.step,l.assistance_revision,l.assistance_reviewed_revision FROM enab.draft_grant g JOIN enab.listing l ON l.id=g.listing_id JOIN enab.product p ON p.id=l.product_id JOIN enab.shop s ON s.id=p.shop_id`;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
export class SellerDelegations {
  private products: WorkspaceProducts;
  private files: WorkspaceFiles;
  constructor(private ctx: WorkspaceContext) {
    this.products = new WorkspaceProducts(ctx);
    this.files = new WorkspaceFiles(ctx);
  }
  dto(g: Row) {
    const now = Date.now();
    let status = g.status;
    if (
      (status === "pending" && Date.parse(iso(g.invite_until)) <= now) ||
      (status === "active" && Date.parse(iso(g.expires_at)) <= now)
    )
      status = "expired";
    if (
      ["pending", "active"].includes(status) &&
      !["draft", "needs_info"].includes(g.listing_status)
    )
      status = "completed";
    return {
      id: g.id,
      draftId: g.product_id,
      listingId: g.listing_id,
      title: g.title ?? "",
      shopId: g.shop_id,
      shopName: g.shop_name,
      email: g.invite_email,
      ownerId: g.invited_by,
      helperId: g.helper_id,
      permission: g.can_edit ? "edit" : "view",
      days: g.grant_days,
      status,
      invitedAt: iso(g.invited_at),
      inviteUntil: iso(g.invite_until),
      acceptedAt: g.accepted_at ? iso(g.accepted_at) : null,
      expiresAt: iso(g.expires_at),
      closedReason: g.closed_reason ?? null,
    };
  }
  async get(c: Client, id: unknown, lock = false) {
    const target = (
      await c.query(
        "SELECT p.id FROM enab.draft_grant g JOIN enab.listing l ON l.id=g.listing_id JOIN enab.product p ON p.id=l.product_id WHERE g.id=$1",
        [this.ctx.id(id)],
      )
    ).rows[0];
    if (!target) throw new NotFoundException("Không tìm thấy lời mời.");
    await c.query(
      `SELECT id FROM enab.product WHERE id=$1 ${lock ? "FOR UPDATE" : "FOR SHARE"}`,
      [target.id],
    );
    const g = (
      await c.query(
        join + " WHERE g.id=$1" + (lock ? " FOR UPDATE OF g,l" : ""),
        [this.ctx.id(id)],
      )
    ).rows[0];
    if (!g) throw new NotFoundException();
    return g;
  }
  async owner(c: Client, actor: string, g: Row) {
    if (g.invited_by !== actor || g.owner_id !== actor)
      throw new NotFoundException("Không tìm thấy lời mời của bạn.");
    await this.ctx.require(c, actor, "draft.delegate", g.shop_id);
  }
  async helper(c: Client, actor: string, g: Row, write = false) {
    if (
      g.helper_id !== actor ||
      !(
        await c.query("SELECT enab.can_assist_draft($1,$2,$3) AS ok", [
          actor,
          g.listing_id,
          write,
        ])
      ).rows[0]?.ok
    )
      throw new ForbiddenException(
        "Lời mời chưa nhận, đã hết hạn hoặc không còn quyền phù hợp.",
      );
    await this.ctx.shop(c, g.invited_by, g.shop_id, "draft.delegate");
    const latest = (
      await c.query(
        "SELECT id FROM enab.listing WHERE product_id=$1 ORDER BY version DESC LIMIT 1",
        [g.product_id],
      )
    ).rows[0];
    if (latest?.id !== g.listing_id)
      throw new ForbiddenException(
        "Quyền không áp dụng cho phiên bản nháp mới.",
      );
  }
  list(actor: string, incoming = false, rawShop?: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const shop = rawShop ? this.ctx.id(rawShop) : null;
      if (!incoming && shop)
        await this.ctx.require(c, actor, "draft.delegate", shop);
      return (
        await c.query(
          join +
            ` WHERE ${incoming ? "(g.helper_id=$1 OR (g.helper_id IS NULL AND g.accepted_at IS NULL AND lower(g.invite_email)=(SELECT lower(email) FROM enab.account WHERE id=$1 AND email_verified_at IS NOT NULL)))" : "g.invited_by=$1 AND enab.has_permission($1,'draft.delegate',s.id)"} AND ($2::uuid IS NULL OR s.id=$2) ORDER BY g.invited_at DESC,g.id LIMIT 100`,
          [actor, shop],
        )
      ).rows.map((g) => this.dto(g));
    });
  }
  invite(actor: string, raw: unknown) {
    const d = validate(delegationInvite, raw),
      hash = createHash("sha256").update(JSON.stringify(d)).digest("hex");
    return this.ctx.tx(actor, async (c) => {
      const p = await this.products.locked(c, actor, d.draftId);
      if (p.owner_id !== actor)
        throw new ForbiddenException("Chỉ chủ shop được cấp quyền.");
      await this.ctx.require(c, actor, "draft.delegate", p.shop_id);
      const l = await this.products.latest(c, p.id);
      if (!["draft", "needs_info"].includes(l.status))
        throw new ConflictException(
          "Lưu một phiên bản nháp đang chỉnh sửa trước khi mời.",
        );
      if (
        (
          await c.query(
            "SELECT id FROM enab.account WHERE id=$1 AND lower(email)=$2",
            [actor, d.email],
          )
        ).rowCount
      )
        throw new BadRequestException("Không thể tự mời chính mình.");
      const old = (
        await c.query(
          "SELECT id,request_hash FROM enab.draft_grant WHERE invited_by=$1 AND request_key=$2",
          [actor, d.requestKey],
        )
      ).rows[0];
      if (old) {
        if (old.request_hash !== hash)
          throw new ConflictException("Mã gửi đã dùng cho lời mời khác.");
        return this.dto(await this.get(c, old.id));
      }
      const limits = (
        await c.query(
          "SELECT count(*) FILTER(WHERE invited_at>=clock_timestamp()-interval '24 hours')::int AS daily,count(*) FILTER(WHERE listing_id=$2 AND ((status='pending' AND invite_until>clock_timestamp()) OR (status='active' AND expires_at>clock_timestamp())))::int AS live FROM enab.draft_grant WHERE invited_by=$1",
          [actor, l.id],
        )
      ).rows[0];
      if (limits.daily >= 20 || limits.live >= 5)
        throw new BadRequestException(
          "Tối đa 20 lời mời mỗi ngày và 5 lượt hỗ trợ còn hiệu lực cho một nháp.",
        );
      const current = (
        await c.query(
          "SELECT id FROM enab.draft_grant WHERE listing_id=$1 AND lower(invite_email)=$2 AND ((status='pending' AND invite_until>clock_timestamp()) OR (status='active' AND expires_at>clock_timestamp()))",
          [l.id, d.email],
        )
      ).rows[0];
      if (current)
        throw new ConflictException(
          "Email này đã có lời mời hoặc quyền còn hiệu lực cho nháp.",
        );
      const row = (
        await c.query(
          "INSERT INTO enab.draft_grant(listing_id,invited_by,invite_email,can_edit,status,invite_until,expires_at,grant_days,request_key,request_hash) VALUES($1,$2,$3,$4,'pending',clock_timestamp()+interval '24 hours',clock_timestamp()+interval '24 hours'+make_interval(days=>$5),$5,$6,$7) RETURNING id",
          [
            l.id,
            actor,
            d.email,
            d.permission === "edit",
            d.days,
            d.requestKey,
            hash,
          ],
        )
      ).rows[0];
      await this.ctx.audit(
        c,
        actor,
        "draft_grant",
        row.id,
        "workspace.delegation.invited",
        {
          productId: p.id,
          listingId: l.id,
          email: d.email,
          permission: d.permission,
          days: d.days,
        },
        p.shop_id,
      );
      const recipient = (
        await c.query(
          "SELECT id FROM enab.account WHERE lower(email)=$1 AND status='active' AND email_verified_at IS NOT NULL",
          [d.email],
        )
      ).rows[0];
      if (recipient)
        await this.ctx.notify(c, recipient.id, "draft-invite:" + row.id, {
          kind: "seller_tools",
          target: "delegation",
          targetId: row.id,
          title: "Lời mời hỗ trợ nháp sản phẩm",
          body: "Xem phạm vi và nhận lời mời trong 24 giờ.",
        });
      return this.dto(await this.get(c, row.id));
    });
  }
  accept(actor: string, id: unknown) {
    return this.ctx.tx(actor, async (c) => {
      let g = await this.get(c, id, true);
      const account = (
        await c.query(
          "SELECT email,email_verified_at FROM enab.account WHERE id=$1 AND status='active'",
          [actor],
        )
      ).rows[0];
      if (
        !account?.email_verified_at ||
        account.email.trim().toLowerCase() !==
          g.invite_email.trim().toLowerCase() ||
        actor === g.invited_by
      )
        throw new NotFoundException(
          "Lời mời không dành cho tài khoản đã xác minh này.",
        );
      if (g.status === "active" && g.helper_id === actor) {
        await this.helper(c, actor, g);
        return this.dto(g);
      }
      await this.ctx.shop(c, g.invited_by, g.shop_id, "draft.delegate");
      if (
        !(
          await c.query("SELECT enab.accept_draft_invite($1,$2) AS ok", [
            actor,
            g.id,
          ])
        ).rows[0]?.ok
      )
        throw new ConflictException(
          "Lời mời đã dùng, hết hạn hoặc nháp đã kết thúc.",
        );
      await c.query(
        "UPDATE enab.draft_grant SET expires_at=accepted_at+make_interval(days=>grant_days) WHERE id=$1",
        [g.id],
      );
      await this.ctx.audit(
        c,
        actor,
        "draft_grant",
        g.id,
        "workspace.delegation.accepted",
        { listingId: g.listing_id, days: g.grant_days },
        g.shop_id,
      );
      await this.ctx.notify(c, g.invited_by, "draft-accepted:" + g.id, {
        kind: "seller_tools",
        target: "delegation",
        targetId: g.id,
        title: "Người hỗ trợ đã nhận lời mời",
        body: "Quyền chỉ áp dụng cho nháp và thời hạn đã chọn.",
      });
      return this.dto(await this.get(c, g.id));
    });
  }
  revoke(actor: string, id: unknown, raw: unknown) {
    const d = validate(delegationReason, raw);
    return this.ctx.tx(actor, async (c) => {
      const g = await this.get(c, id, true);
      await this.owner(c, actor, g);
      if (g.status === "revoked") return this.dto(g);
      if (!["pending", "active"].includes(g.status))
        throw new ConflictException("Lượt hỗ trợ đã kết thúc.");
      await c.query(
        "UPDATE enab.draft_grant SET status='revoked',revoked_at=clock_timestamp(),revoked_by=$2,closed_reason=$3 WHERE id=$1",
        [g.id, actor, d.reason],
      );
      await this.ctx.audit(
        c,
        actor,
        "draft_grant",
        g.id,
        "workspace.delegation.revoked",
        { reason: d.reason },
        g.shop_id,
      );
      return this.dto(await this.get(c, g.id));
    });
  }
  detail(actor: string, id: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const g = await this.get(c, id);
      if (g.invited_by !== actor && g.helper_id !== actor) {
        if (g.helper_id !== null || g.accepted_at !== null)
          throw new NotFoundException();
        const a = (
          await c.query(
            "SELECT lower(email) AS email,email_verified_at FROM enab.account WHERE id=$1",
            [actor],
          )
        ).rows[0];
        if (!a?.email_verified_at || a.email !== g.invite_email.toLowerCase())
          throw new NotFoundException();
      }
      return this.dto(g);
    });
  }
  read(actor: string, id: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const g = await this.get(c, id);
      await this.helper(c, actor, g);
      const p = (
          await c.query("SELECT * FROM enab.product WHERE id=$1", [
            g.product_id,
          ])
        ).rows[0],
        l = await this.products.latest(c, p.id);
      const { originEvidenceIds, ...data } = await this.products.data(c, p, l);
      return {
        grant: this.dto(g),
        draft: {
          id: p.id,
          revision: p.workspace_revision,
          step: l.step + 1,
          data,
        },
        categories: (
          await c.query(
            "SELECT name,rules FROM enab.category WHERE active=true ORDER BY name",
          )
        ).rows,
      };
    });
  }
  save(actor: string, id: unknown, raw: unknown) {
    const d = validate(delegationSave, raw);
    return this.ctx.tx(actor, async (c) => {
      const g = await this.get(c, id, true);
      await this.helper(c, actor, g, true);
      if (g.workspace_revision !== d.revision)
        throw new ConflictException(
          "Nháp đã đổi ở nơi khác. Tải bản mới để so sánh.",
        );
      const p = (
          await c.query("SELECT * FROM enab.product WHERE id=$1", [
            g.product_id,
          ])
        ).rows[0],
        l = await this.products.latest(c, p.id),
        old = await this.products.data(c, p, l);
      const data = {
        ...d.data,
        originEvidenceIds: old.originEvidenceIds ?? [],
      };
      if (
        data.category &&
        !(
          await c.query(
            "SELECT id FROM enab.category WHERE name=$1 AND active=true",
            [data.category],
          )
        ).rowCount
      )
        throw new BadRequestException("Danh mục không còn hoạt động.");
      if (data.image !== old.image) {
        const file = data.image.startsWith("image:")
          ? this.ctx.id(data.image.slice(6))
          : null;
        if (
          !file ||
          !(
            await c.query(
              "SELECT id FROM enab.workspace_file WHERE id=$1 AND target_id=$2 AND purpose='product_image' AND owner_id=$3",
              [file, p.id, actor],
            )
          ).rowCount
        )
          throw new BadRequestException(
            "Chỉ dùng ảnh tải trong lượt hỗ trợ này.",
          );
      }
      const changed = Object.keys(data).filter(
        (k) => JSON.stringify((data as Row)[k]) !== JSON.stringify(old[k]),
      );
      if (!changed.length) return { revision: p.workspace_revision };
      await c.query(
        "UPDATE enab.listing SET title=$2,description=$3,origin=$4,attributes=$5,draft_data=$6,updated_by=$7,assistance_revision=assistance_revision+1 WHERE id=$1",
        [
          l.id,
          data.name,
          data.description,
          data.origin,
          JSON.stringify(data.attributes),
          JSON.stringify(data),
          actor,
        ],
      );
      const updated = (
        await c.query(
          "UPDATE enab.product SET workspace_revision=workspace_revision+1 WHERE id=$1 RETURNING workspace_revision",
          [p.id],
        )
      ).rows[0];
      await this.ctx.audit(
        c,
        actor,
        "draft_grant",
        g.id,
        "workspace.delegation.saved",
        {
          productId: p.id,
          listingId: l.id,
          revision: updated.workspace_revision,
          changes: Object.fromEntries(
            changed.map((k) => [
              k,
              { before: old[k], after: (data as Row)[k] },
            ]),
          ),
        },
        p.shop_id,
      );
      return { revision: updated.workspace_revision };
    });
  }
  image(actor: string, id: unknown, raw: unknown) {
    const d = validate(evidenceFile, raw);
    return this.ctx.tx(actor, async (c) => {
      const g = await this.get(c, id, true);
      await this.helper(c, actor, g, true);
      const f = await this.files.insert(
        c,
        actor,
        "product_image",
        g.product_id,
        d,
      );
      return { image: "image:" + f.id };
    });
  }
  history(actor: string, id: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const g = await this.get(c, id);
      await this.owner(c, actor, g);
      return (
        await c.query(
          "SELECT id,actor_id,action AS kind,created_at,reason AS details FROM enab.audit_event WHERE entity_type='draft_grant' AND entity_id=$1 AND action LIKE 'workspace.%' ORDER BY created_at,id LIMIT 200",
          [g.id],
        )
      ).rows.map((e) => ({ ...e, details: JSON.parse(e.details ?? "{}") }));
    });
  }
  review(actor: string, rawId: unknown, raw: unknown) {
    const d = validate(z.object({ revision }).strict(), raw);
    return this.ctx.tx(actor, async (c) => {
      const p = await this.products.locked(c, actor, rawId);
      if (p.owner_id !== actor)
        throw new ForbiddenException("Chỉ chủ shop được rà soát hỗ trợ.");
      const l = await this.products.latest(c, p.id);
      if (
        p.workspace_revision !== d.revision ||
        !["draft", "needs_info"].includes(l.status)
      )
        throw new ConflictException(
          "Nháp đã thay đổi hoặc không còn được rà soát.",
        );
      await c.query(
        "UPDATE enab.listing SET assistance_reviewed_revision=assistance_revision,assistance_reviewed_by=$2,assistance_reviewed_at=clock_timestamp() WHERE id=$1",
        [l.id, actor],
      );
      await c.query(
        "UPDATE enab.product SET workspace_revision=workspace_revision+1 WHERE id=$1",
        [p.id],
      );
      await this.ctx.audit(
        c,
        actor,
        "product",
        p.id,
        "workspace.delegation.owner-reviewed",
        { listingId: l.id, assistanceRevision: l.assistance_revision },
        p.shop_id,
      );
      return { ok: true };
    });
  }
}
