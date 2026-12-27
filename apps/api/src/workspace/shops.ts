// Shop operations and payout-destination form adapted from vu-lam; no demo authority/finance.
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { createCipheriv, randomBytes } from "node:crypto";
import { z } from "zod";
import { shopFields, revision, payoutInput } from "@enab/shared/workspace";
import { validate } from "../account";
import { providerClient, type AuthContext } from "../auth-context";
import { WorkspaceContext, type Client } from "./context";
import { WorkspaceFiles } from "./files";
export const shopLimits = {
  shippingPolicy: ["Theo báo giá giao hàng tại bước xác nhận"],
  returnPolicy: ["Đổi trả trong 7 ngày"],
  contact: ["Tin nhắn trên sàn", "Trung tâm hỗ trợ của sàn"],
};
export class WorkspaceShops {
  private files: WorkspaceFiles;
  constructor(
    private ctx: WorkspaceContext,
    private authFactory = providerClient,
  ) {
    this.files = new WorkspaceFiles(ctx);
  }
  profileData(s: Record<string, any>) {
    return {
      name: s.name,
      introduction: s.description ?? "",
      story: s.profile?.publishStory === true ? (s.profile.story ?? "") : "",
      publishStory: s.profile?.publishStory !== false,
      publishContact: s.profile?.publishContact === true,
      phone: s.profile?.publishContact === true ? (s.profile.phone ?? "") : "",
      email: s.profile?.publishContact === true ? (s.profile.email ?? "") : "",
      policy: s.profile?.policy ?? "",
      contact: s.profile?.contact ?? shopLimits.contact[0],
      shippingPolicy: s.profile?.shippingPolicy ?? shopLimits.shippingPolicy[0],
      returnPolicy: s.profile?.returnPolicy ?? shopLimits.returnPolicy[0],
      logo: s.logo_key ?? "",
      banner: s.cover_key ?? "",
    };
  }
  async accessible(
    c: Client,
    actor: string,
    raw: unknown,
    review = false,
    lock = true,
  ) {
    if (!review) return this.ctx.shop(c, actor, raw, "shop.edit", lock);
    await this.ctx.require(c, actor, "application.review");
    const id = this.ctx.id(raw);
    const s = (
      await c.query(
        `SELECT * FROM enab.shop WHERE id=$1 AND owner_deleted_at IS NULL AND NOT EXISTS(SELECT FROM enab.application a WHERE a.id=shop.application_id AND a.retired_at IS NOT NULL) ${lock ? "FOR UPDATE" : ""}`,
        [id],
      )
    ).rows[0];
    if (
      !s ||
      s.owner_id === actor ||
      (
        await c.query(
          "SELECT 1 FROM enab.shop_role WHERE shop_id=$1 AND user_id=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp()) LIMIT 1",
          [s.id, actor],
        )
      ).rowCount
    )
      throw new NotFoundException("Không tìm thấy gian hàng cần xét duyệt.");
    return s;
  }
  async profileIn(c: Client, actor: string, raw: unknown) {
    const owner = raw
      ? await this.ctx.permission(c, actor, "shop.edit", this.ctx.id(raw))
      : true;
    const s = await this.accessible(c, actor, raw, !owner, false);
    const pending = s.pending_profile && { ...s.pending_profile };
    if (!owner && pending) {
      delete pending.pickupAddress;
      delete pending.returnAddress;
      if (!pending.publishContact) {
        delete pending.phone;
        delete pending.email;
      }
      if (pending.publishStory === false) delete pending.story;
    }
    return {
      shopId: s.id,
      reviewStatus: s.pending_status,
      hasDraft: !!s.draft_profile,
      paused: s.profile?.sellerPaused === true,
      limits: shopLimits,
      rights: (
        await c.query(
          `SELECT a.authority_until::text AS "authorityUntil", a.status AS verification,
          (SELECT g.status FROM enab.b2b_grant g JOIN enab.b2b_policy p ON p.id=g.policy_id
           WHERE g.shop_id=$2 AND g.status IN ('active','pilot') AND g.expires_at>now() AND p.status='active'
           ORDER BY g.created_at DESC LIMIT 1) AS business
         FROM enab.application a WHERE a.id=$1`,
          [s.application_id, s.id],
        )
      ).rows[0],
      revision: s.workspace_revision,
      draft: owner && s.draft_profile ? s.draft_profile : this.profileData(s),
      published: this.profileData(s),
      pending,
      pending_revision: s.pending_revision,
      decision_reason: s.profile_reason,
    };
  }
  profile(actor: string, id: unknown) {
    return this.ctx.tx(actor, (c) => this.profileIn(c, actor, id));
  }
  validatePolicy(d: Record<string, any>) {
    for (const [key, options] of Object.entries(shopLimits))
      if (!options.includes(d[key]))
        throw new BadRequestException(
          "Chính sách " + key + " không phù hợp giới hạn sàn.",
        );
  }
  save(actor: string, shopId: unknown, raw: unknown) {
    const d = validate(z.object({ revision, data: shopFields }).strict(), raw);
    return this.ctx.tx(actor, async (c) => {
      const s = await this.accessible(c, actor, shopId);
      if (
        s.workspace_revision !== d.revision ||
        s.pending_status === "submitted"
      )
        throw new ConflictException("Hồ sơ đang duyệt hoặc đã đổi phiên bản.");
      const data = { ...d.data };
      const contacts = [
        data.phone,
        data.email,
        data.pickupAddress,
        data.returnAddress,
        data.policy,
      ];
      if (
        (data.publishContact || contacts.some(Boolean)) &&
        !contacts.every(Boolean)
      )
        throw new BadRequestException(
          "Vui lòng điền đủ thông tin liên hệ, địa chỉ và chính sách.",
        );
      for (const field of Object.keys(
        shopLimits,
      ) as (keyof typeof shopLimits)[])
        data[field] ||= shopLimits[field][0];
      this.validatePolicy(data);
      for (const field of ["logo", "banner"] as const) {
        if (data[field].startsWith("data:")) {
          const f = await this.files.insert(c, actor, "shop_image", s.id, {
            filename: field + ".webp",
            content: data[field],
          });
          data[field] = "image:" + f.id;
        } else if (data[field].startsWith("image:")) {
          if (
            !(
              await c.query(
                "SELECT id FROM enab.workspace_file WHERE id=$1 AND target_id=$2 AND purpose='shop_image' AND owner_id=$3",
                [this.ctx.id(data[field].slice(6)), s.id, actor],
              )
            ).rowCount
          )
            throw new BadRequestException("Ảnh không thuộc gian hàng.");
        } else if (
          data[field] &&
          ![s.logo_key, s.cover_key].includes(data[field])
        )
          throw new BadRequestException(
            "Tải ảnh của gian hàng lên trước khi lưu.",
          );
      }
      await c.query(
        "UPDATE enab.shop SET draft_profile=$2,pending_status=NULL,workspace_revision=workspace_revision+1 WHERE id=$1",
        [s.id, JSON.stringify(data)],
      );
      await this.ctx.audit(
        c,
        actor,
        "shop",
        s.id,
        "workspace.shop.save",
        { revision: s.workspace_revision + 1 },
        s.id,
      );
      return this.profileIn(c, actor, s.id);
    });
  }
  submit(actor: string, shopId: unknown, raw: unknown) {
    const d = validate(z.object({ revision }).strict(), raw);
    return this.ctx.tx(actor, async (c) => {
      const s = await this.accessible(c, actor, shopId);
      if (
        s.workspace_revision !== d.revision ||
        s.pending_status === "submitted" ||
        !s.draft_profile
      )
        throw new ConflictException("Hồ sơ chưa lưu hoặc đã thay đổi.");
      validate(shopFields, s.draft_profile);
      this.validatePolicy(s.draft_profile);
      await c.query(
        "UPDATE enab.shop SET pending_profile=draft_profile,pending_revision=workspace_revision,pending_status='submitted',profile_reason=NULL WHERE id=$1",
        [s.id],
      );
      await this.ctx.audit(
        c,
        actor,
        "shop",
        s.id,
        "workspace.shop.submit",
        { revision: d.revision },
        s.id,
      );
      return { ok: true };
    });
  }
  decide(actor: string, shopId: unknown, raw: unknown) {
    const d = validate(
      z
        .object({
          revision,
          action: z.enum(["approved", "rejected"]),
          reason: z.string().trim().max(2000).default(""),
        })
        .strict()
        .refine((x) => x.action === "approved" || x.reason.length >= 3),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const s = await this.accessible(c, actor, shopId, true);
      if (
        s.pending_revision !== d.revision ||
        s.pending_status !== "submitted" ||
        !s.pending_profile
      )
        throw new ConflictException("Không còn đúng phiên bản chờ duyệt.");
      if (d.action === "approved") {
        this.validatePolicy(s.pending_profile);
        const p = s.pending_profile;
        const assets: Record<string, string> = {};
        for (const field of ["logo", "banner"])
          assets[field] = p[field]?.startsWith("image:")
            ? "/api/backend/workspace/media/" + this.ctx.id(p[field].slice(6))
            : (p[field] ?? "");
        await c.query(
          "UPDATE enab.shop SET name=$2,description=$3,logo_key=$4,cover_key=$5,profile=profile||$6::jsonb WHERE id=$1",
          [
            s.id,
            p.name,
            p.introduction,
            assets.logo,
            assets.banner,
            JSON.stringify({
              story: p.publishStory === false ? "" : (p.story ?? ""),
              publishStory: p.publishStory !== false,
              publishContact: p.publishContact === true,
              phone: p.publishContact ? p.phone : "",
              email: p.publishContact ? p.email : "",
              policy: p.policy ?? "",
              contact: p.contact,
              shippingPolicy: p.shippingPolicy,
              returnPolicy: p.returnPolicy,
            }),
          ],
        );
        for (const f of ["logo", "banner"])
          if (p[f]?.startsWith("image:"))
            await c.query(
              "UPDATE enab.workspace_file SET published_at=coalesce(published_at,clock_timestamp()) WHERE id=$1 AND target_id=$2 AND purpose='shop_image'",
              [this.ctx.id(p[f].slice(6)), s.id],
            );
      }
      await c.query(
        "UPDATE enab.shop SET pending_profile=NULL,pending_revision=NULL,pending_status=$2,profile_reason=$3,workspace_revision=workspace_revision+1 WHERE id=$1",
        [s.id, d.action, d.reason],
      );
      await this.ctx.audit(
        c,
        actor,
        "shop",
        s.id,
        "workspace.shop.decision",
        { action: d.action, reason: d.reason, revision: d.revision },
        s.id,
      );
      await this.ctx.notify(
        c,
        s.owner_id,
        "workspace-shop:" + s.id + ":" + (s.workspace_revision + 1),
        {
          kind: "workspace",
          title: "Hồ sơ gian hàng có kết quả",
          body: d.reason || d.action,
          shopId: s.id,
        },
      );
      return { ok: true };
    });
  }
  setPause(actor: string, rawId: unknown, raw: unknown) {
    const id = this.ctx.id(rawId);
    const input = validate(
      z
        .object({
          paused: z.boolean(),
          reason: z.string().trim().min(1).max(500),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const shop = await this.ctx.shop(c, actor, id, "shop.edit", true);
      if (shop.owner_id !== actor) throw new ForbiddenException();
      // Keep platform suspension and seller access independent of a voluntary pause.
      await c.query(
        "UPDATE enab.shop SET profile=profile||jsonb_build_object('sellerPaused',$2::boolean) WHERE id=$1",
        [id, input.paused],
      );
      await this.ctx.audit(
        c,
        actor,
        "shop",
        id,
        "workspace.shop.pause",
        input,
        id,
      );
      return { paused: input.paused };
    });
  }
  status(actor: string, shopId: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const id = shopId
        ? this.ctx.id(shopId)
        : (
            await c.query(
              "SELECT id FROM enab.shop WHERE owner_id=$1 ORDER BY status='active' DESC,id LIMIT 1",
              [actor],
            )
          ).rows[0]?.id;
      if (!id) return { status: "pending" };
      const s = (await c.query("SELECT * FROM enab.shop WHERE id=$1", [id]))
        .rows[0];
      if (
        !s ||
        (s.owner_id !== actor &&
          !(await this.ctx.permission(c, actor, "application.review")))
      )
        throw new NotFoundException();
      return { status: s.status === "closed" ? "revoked" : s.status };
    });
  }
  changeStatus(actor: string, shopId: unknown, raw: unknown) {
    const d = validate(
      z
        .object({
          status: z.enum(["active", "suspended", "revoked"]),
          reason: z.string().trim().min(3).max(2000),
          revision,
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const s = await this.accessible(c, actor, shopId, true);
      if (s.workspace_revision !== d.revision)
        throw new ConflictException("Trạng thái shop đã thay đổi.");
      await c.query(
        "UPDATE enab.shop SET status=$2,workspace_revision=workspace_revision+1 WHERE id=$1",
        [s.id, d.status === "revoked" ? "closed" : d.status],
      );
      await this.ctx.audit(
        c,
        actor,
        "shop",
        s.id,
        "workspace.shop.status",
        { status: d.status, reason: d.reason },
        s.id,
      );
      await this.ctx.notify(
        c,
        s.owner_id,
        "workspace-shop-status:" + s.id + ":" + (s.workspace_revision + 1),
        {
          kind: "workspace",
          title: "Quyền bán đã thay đổi",
          body: d.reason,
          shopId: s.id,
        },
      );
      return { ok: true };
    });
  }
  operations(
    actor: string,
    shopId: unknown,
    rawDays: unknown,
    rawKind: unknown = "pending",
    rawOffset: unknown = 0,
  ) {
    const days = validate(
        z.coerce
          .number()
          .int()
          .refine((n) => [7, 30].includes(n)),
        rawDays ?? 7,
      ),
      kind = validate(
        z.enum(["pending", "overdue", "all", "drafts"]),
        rawKind ?? "pending",
      ),
      offset = validate(
        z.coerce.number().int().min(0).max(100000),
        rawOffset ?? 0,
      );
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, shopId);
      const counts = (
        await c.query(
          `WITH o AS(SELECT status,handover_by FROM enab.sales_order WHERE shop_id=$1 AND created_at>=clock_timestamp()-make_interval(days=>$2)),d AS(SELECT l.* FROM enab.product p JOIN LATERAL(SELECT * FROM enab.listing WHERE product_id=p.id ORDER BY version DESC LIMIT 1)l ON true WHERE p.shop_id=$1) SELECT (SELECT count(*)::int FROM o) AS all,(SELECT count(*)::int FROM o WHERE status IN('pending','confirmed','processing')) AS pending,(SELECT count(*)::int FROM o WHERE handover_by<clock_timestamp() AND status IN('pending','confirmed','processing')) AS overdue,(SELECT count(*)::int FROM d WHERE status IN('draft','needs_info','rejected') AND updated_at>=clock_timestamp()-make_interval(days=>$2)) AS drafts`,
          [s.id, days],
        )
      ).rows[0];
      const rows =
        kind === "drafts"
          ? (
              await c.query(
                `SELECT p.id,l.title AS item,l.updated_at AS placed_at FROM enab.product p JOIN LATERAL(SELECT * FROM enab.listing WHERE product_id=p.id ORDER BY version DESC LIMIT 1)l ON true WHERE p.shop_id=$1 AND l.status IN('draft','needs_info','rejected') AND l.updated_at>=clock_timestamp()-make_interval(days=>$2) ORDER BY l.updated_at DESC,p.id LIMIT 25 OFFSET $3`,
                [s.id, days, offset],
              )
            ).rows
          : (
              await c.query(
                `SELECT id,order_no::text AS number,created_at AS placed_at,handover_by AS due_at,status,status IN('completed','cancelled') AS completed,shop_name_snapshot AS item FROM enab.sales_order WHERE shop_id=$1 AND created_at>=clock_timestamp()-make_interval(days=>$2) AND ($3='all' OR (status IN('pending','confirmed','processing') AND ($3='pending' OR handover_by<clock_timestamp()))) ORDER BY created_at DESC,id LIMIT 25 OFFSET $4`,
                [s.id, days, kind, offset],
              )
            ).rows;
      return {
        limits: shopLimits,
        serverNow: new Date().toISOString(),
        days,
        kind,
        offset,
        total: counts[kind],
        counts,
        orders: rows,
        hasMore: offset + rows.length < counts[kind],
      };
    });
  }
  payout(actor: string, shopId: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, shopId, "payout.destination");
      const r = (
        await c.query(
          "SELECT masked_label,created_at AS updated_at FROM enab.payout_account WHERE shop_id=$1 ORDER BY created_at DESC,id LIMIT 1",
          [s.id],
        )
      ).rows[0];
      return r ?? null;
    });
  }
  async savePayout(auth: AuthContext, shopId: unknown, raw: unknown) {
    const d = validate(payoutInput, raw);
    const key = Buffer.from(process.env.PAYOUT_DATA_KEY ?? "", "base64");
    if (key.length !== 32)
      throw new ServiceUnavailableException(
        "Chức năng lưu thông tin nhận tiền chưa được cấu hình.",
      );
    await this.reauthenticate(auth, d.password);
    return this.ctx.tx(auth.id, async (c) => {
      const s = await this.ctx.shop(c, auth.id, shopId, "payout.destination");
      const iv = randomBytes(12),
        cipher = createCipheriv("aes-256-gcm", key, iv),
        body = Buffer.concat([
          cipher.update(d.accountNumber, "utf8"),
          cipher.final(),
        ]);
      const encrypted =
        "enc:v1:" +
        Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
      const masked = d.bankName + " · •••• " + d.accountNumber.slice(-4);
      const r = (
        await c.query(
          "INSERT INTO enab.payout_account(shop_id,recipient_ref,masked_label) VALUES($1,$2,$3) RETURNING id,masked_label,created_at AS updated_at",
          [s.id, encrypted, masked],
        )
      ).rows[0];
      await this.ctx.audit(
        c,
        auth.id,
        "shop",
        s.id,
        "workspace.payout.destination",
        { destinationId: r.id, reauthenticated: true },
        s.id,
      );
      await this.ctx.notify(c, s.owner_id, "workspace-payout:" + r.id, {
        kind: "workspace",
        title: "Thông tin nhận tiền đã thay đổi",
        body: "Thông tin mới đang chờ xác minh; chưa phát sinh chi trả.",
        shopId: s.id,
      });
      return r;
    });
  }
  private async reauthenticate(auth: AuthContext, password: string) {
    const client = this.authFactory();
    let result;
    try {
      result = await client.auth.signInWithPassword({
        email: auth.user.email!,
        password,
      });
    } catch {
      throw new ServiceUnavailableException(
        "Dịch vụ xác thực lại đang gián đoạn.",
      );
    }
    if (
      result.error &&
      (!result.error.status ||
        result.error.status >= 500 ||
        result.error.status === 429)
    )
      throw new ServiceUnavailableException(
        "Dịch vụ xác thực lại đang gián đoạn. Vui lòng thử lại.",
      );
    if (result.error || result.data.user?.id !== auth.user.id)
      throw new BadRequestException("Mật khẩu hiện tại không đúng.");
    try {
      await client.auth.signOut({ scope: "local" });
    } catch {}
    if (Date.parse(auth.expiresAt) <= Date.now())
      throw new UnauthorizedException("Phiên đã hết hạn.");
  }
  private async checkClosure(
    c: Client,
    actor: string,
    id: string,
    lock: boolean,
  ) {
    const shop = await this.ctx.shop(c, actor, id, "shop.edit", lock);
    if (shop.owner_id !== actor)
      throw new ForbiddenException("Chỉ chủ gian hàng mới được xóa.");
    const {
      rows: [flags],
    } = await c.query(
      `
      WITH orders AS (SELECT * FROM enab.sales_order WHERE shop_id=$1)
      SELECT
      EXISTS(SELECT FROM orders WHERE status NOT IN ('completed','cancelled')) AS orders,
      EXISTS(SELECT FROM orders o WHERE o.status='completed' AND
        coalesce((SELECT max(delivered_at) FROM enab.shipment WHERE order_id=o.id),o.completed_at,now())+
        make_interval(days=>coalesce((o.after_sales_policy->>'returnDays')::int,7)) >= now())
      OR EXISTS(SELECT FROM enab.return_case r JOIN orders o ON o.id=r.order_id
        WHERE r.status NOT IN ('closed','rejected') OR r.appeal_status='open' OR
        (r.status='rejected' AND r.appeal_status IS NULL AND r.decision_at+make_interval(days=>coalesce((o.after_sales_policy->>'appealDays')::int,7)) >= now()))
      OR EXISTS(SELECT FROM enab.ticket t WHERE t.status<>'closed' AND
        (t.order_id IN (SELECT id FROM orders) OR t.target_id=$1 OR t.settlement_id IN (SELECT id FROM enab.settlement WHERE shop_id=$1))) AS cases,
      EXISTS(SELECT FROM enab.payment WHERE order_id IN(SELECT id FROM orders) AND status='pending')
      OR EXISTS(SELECT FROM enab.refund WHERE order_id IN(SELECT id FROM orders) AND status<>'succeeded')
      OR EXISTS(SELECT FROM enab.settlement WHERE shop_id=$1 AND status<>'paid')
      OR EXISTS(SELECT FROM enab.ledger_entry WHERE shop_id=$1 AND settlement_id IS NULL)
      OR EXISTS(SELECT FROM enab.payout WHERE shop_id=$1 AND status='pending')
      OR EXISTS(SELECT FROM enab.manual_finance_proof WHERE shop_id=$1 AND status='submitted')
      OR EXISTS(SELECT FROM orders o WHERE o.status='completed' AND o.total>0 AND NOT EXISTS(SELECT FROM enab.ledger_entry l WHERE l.order_id=o.id AND l.kind='sale')) AS finance,
      EXISTS(SELECT FROM enab.sku WHERE shop_id=$1 AND held>0) AS reserved,
      EXISTS(SELECT FROM enab.b2b_order WHERE shop_id=$1 AND status NOT IN ('completed','cancelled'))
      OR EXISTS(SELECT FROM enab.b2b_quote WHERE shop_id=$1 AND status IN ('sent','revision_requested') AND expires_at>now())
      OR EXISTS(SELECT FROM enab.b2b_offer WHERE shop_id=$1 AND status IN ('approved','submitted'))
      OR EXISTS(SELECT FROM enab.b2b_assessment WHERE shop_id=$1 AND status='submitted') AS business,
      EXISTS(SELECT FROM enab.listing l JOIN enab.product p ON p.id=l.product_id WHERE p.shop_id=$1 AND l.status='submitted')
      OR EXISTS(SELECT FROM enab.claim WHERE shop_id=$1 AND status IN ('submitted','appealed'))
      OR EXISTS(SELECT FROM enab.community_tag WHERE application_id=$2 AND (status IN ('submitted','needs_info') OR (status='approved' AND valid_until>now()))) AS reviews,
      EXISTS(SELECT FROM enab.draft_grant g JOIN enab.listing l ON l.id=g.listing_id JOIN enab.product p ON p.id=l.product_id
        WHERE p.shop_id=$1 AND ((g.status='pending' AND g.invite_until>now()) OR (g.status='active' AND g.expires_at>now())))
      OR EXISTS(SELECT FROM enab.shop_role WHERE shop_id=$1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now())) AS delegated
    `,
      [id, shop.application_id],
    );
    const blockers = [
      flags.orders && "Hoàn tất hoặc hủy các đơn hàng đang xử lý.",
      flags.cases &&
        "Chờ hết hạn đổi trả và xử lý xong yêu cầu hỗ trợ, đổi trả, tranh chấp.",
      flags.finance &&
        "Hoàn tất thanh toán, hoàn tiền, đối soát và chi trả còn tồn.",
      flags.reserved && "Xử lý số lượng hàng đang được giữ cho đơn hàng.",
      flags.business &&
        "Hoàn tất đơn, báo giá, chào bán và hồ sơ B2B đang xử lý.",
      (shop.pending_status === "submitted" || flags.reviews) &&
        "Xử lý các hồ sơ, sản phẩm chờ duyệt và xác minh còn hiệu lực.",
      flags.delegated && "Thu hồi các quyền và lời mời ủy quyền còn hiệu lực.",
    ].filter(Boolean) as string[];
    return { shop, blockers };
  }
  closure(actor: string, raw: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const { shop, blockers } = await this.checkClosure(
        c,
        actor,
        this.ctx.id(raw),
        false,
      );
      return { name: shop.name, revision: shop.workspace_revision, blockers };
    });
  }
  async closeShop(auth: AuthContext, rawId: unknown, raw: unknown) {
    const id = this.ctx.id(rawId);
    const d = validate(
      z
        .object({
          revision,
          confirmName: z.string().min(1).max(300),
          password: z.string().min(1).max(1024),
        })
        .strict(),
      raw,
    );
    await this.reauthenticate(auth, d.password);
    return this.ctx.tx(auth.id, async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        "seller-admission:" + auth.id,
      ]);
      const { shop, blockers } = await this.checkClosure(c, auth.id, id, true);
      if (shop.workspace_revision !== d.revision || shop.name !== d.confirmName)
        throw new ConflictException(
          "Tên hoặc thông tin gian hàng đã thay đổi. Hãy kiểm tra lại.",
        );
      if (blockers.length) throw new ConflictException(blockers.join(" "));
      await c.query(
        "UPDATE enab.shop SET status='closed',owner_deleted_at=clock_timestamp(),workspace_revision=workspace_revision+1 WHERE id=$1 AND owner_id=$2",
        [id, auth.id],
      );
      const result = await c.query(
        "UPDATE enab.application SET retired_at=clock_timestamp(),revision=revision+1 WHERE id=$1 AND applicant_id=$2 AND retired_at IS NULL",
        [shop.application_id, auth.id],
      );
      if (result.rowCount !== 1)
        throw new ConflictException("Hồ sơ không còn khớp với gian hàng.");
      await this.ctx.audit(
        c,
        auth.id,
        "shop",
        id,
        "workspace.shop.owner_deleted",
        { applicationId: shop.application_id },
        id,
      );
      await this.ctx.notify(c, auth.id, "shop-closed:" + id, {
        kind: "workspace",
        title: "Đã xóa gian hàng",
        body:
          shop.name + " đã ngừng hoạt động. Lịch sử giao dịch được lưu trữ.",
      });
      return { ok: true };
    });
  }
}
