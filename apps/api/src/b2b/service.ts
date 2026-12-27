import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import type { PoolClient } from "pg";
import {
  b2bPolicyInput,
  b2bAssessmentInput,
  b2bGateInput,
  b2bGrantInput,
  b2bOfferInput,
  b2bRfqInput,
  b2bQuoteInput,
  b2bSave,
  b2bAction,
} from "@enab/shared/b2b";
import { validate } from "../account";
import { WorkspaceContext } from "../workspace/context";
import { portalCommand } from "../admin/command";
const manage = "admin.b2b.manage",
  read = "admin.b2b.read";
export class B2BService {
  constructor(readonly ctx: WorkspaceContext) {}
  private async row(
    c: PoolClient,
    table:
      | "b2b_policy"
      | "b2b_assessment"
      | "b2b_grant"
      | "b2b_offer"
      | "b2b_rfq"
      | "b2b_quote"
      | "b2b_order",
    id: string,
    lock = false,
  ) {
    const r = (
      await c.query(
        `SELECT * FROM enab.${table} WHERE id=$1 ${lock ? "FOR UPDATE" : ""}`,
        [this.ctx.id(id)],
      )
    ).rows[0];
    if (!r) throw new NotFoundException("Không có dữ liệu B2B phù hợp.");
    return r;
  }
  private async independent(
    c: PoolClient,
    actor: string,
    shop: string,
    submitter?: string,
  ) {
    const s = (
      await c.query(`SELECT owner_id FROM enab.shop WHERE id=$1`, [shop])
    ).rows[0];
    if (
      s?.owner_id === actor ||
      submitter === actor ||
      (
        await c.query(
          `SELECT 1 FROM enab.shop_role WHERE shop_id=$1 AND user_id=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp())`,
          [shop, actor],
        )
      ).rowCount
    )
      throw new ForbiddenException(
        "Người xét duyệt phải độc lập với gian hàng và người nộp.",
      );
  }
  private async validShop(c: PoolClient, id: string) {
    const s = (
      await c.query(
        `SELECT s.*,a.subject_type FROM enab.shop s JOIN enab.application a ON a.id=s.application_id JOIN enab.account u ON u.id=s.owner_id WHERE s.id=$1 AND s.status='active' AND a.status='approved' AND u.status='active' AND u.closed_at IS NULL AND (a.subject_type='individual' OR (a.authority_until>=current_date AND a.details->>'scope'='sell')) FOR SHARE OF s`,
        [id],
      )
    ).rows[0];
    if (!s) throw new ConflictException("Gian hàng chưa đủ tư cách hoạt động.");
    return s;
  }
  // Read-only users must not need UPDATE RLS on grants or policies just to lock them.
  // Lifecycle commands use the same policy -> grant advisory order.
  private async policyLock(c: PoolClient, id: string, exclusive = false) {
    await c.query(
      `SELECT ${exclusive ? "pg_advisory_xact_lock" : "pg_advisory_xact_lock_shared"}(hashtextextended($1,0))`,
      ["b2b-policy:" + this.ctx.id(id)],
    );
  }
  private async grantLock(c: PoolClient, id: string, exclusive = false) {
    const hint = await this.row(c, "b2b_grant", id);
    await this.policyLock(c, hint.policy_id);
    await c.query(
      `SELECT ${exclusive ? "pg_advisory_xact_lock" : "pg_advisory_xact_lock_shared"}(hashtextextended($1,0))`,
      ["b2b-grant:" + this.ctx.id(id)],
    );
    return this.row(c, "b2b_grant", id);
  }
  private async validGrant(c: PoolClient, id: string, exclusive = false) {
    const g = await this.grantLock(c, id, exclusive);
    if (
      (await c.query("SELECT to_regclass('enab.b2b_pause') AS ready")).rows[0]
        ?.ready &&
      (
        await c.query("SELECT grant_id FROM enab.b2b_pause WHERE grant_id=$1", [
          id,
        ])
      ).rowCount
    )
      throw new ConflictException(
        "Gian hàng đã tự nguyện ngừng nhận giao dịch mới.",
      );
    if (
      !["pilot", "active"].includes(g.status) ||
      Date.parse(g.expires_at) <= Date.now()
    )
      throw new ConflictException("Quyền B2B đã hết hiệu lực hoặc bị hạn chế.");
    await this.validShop(c, g.shop_id);
    const p = await this.row(c, "b2b_policy", g.policy_id);
    if (p.status !== "active")
      throw new ConflictException(
        "Chưa có chính sách B2B được duyệt và kích hoạt.",
      );
    return { g, p };
  }
  savePolicy(actor: string, raw: unknown, id?: string) {
    const b = validate(b2bSave, raw),
      data = validate(b2bPolicyInput, b.data);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return portalCommand(
        c,
        "b2b_command",
        actor,
        b.requestKey,
        { method: "policy-save", id: id ?? null, ...b },
        async () => {
          if (id) {
            const old = await this.row(c, "b2b_policy", id, true);
            if (
              old.revision !== b.revision ||
              !["draft", "needs_info", "rejected", "hidden"].includes(
                old.status,
              )
            )
              throw new ConflictException(
                "Phiên bản hoặc trạng thái chính sách không cho sửa.",
              );
            return (
              await c.query(
                `UPDATE enab.b2b_policy SET title=$2,data=$3,status='draft',reviewed_by=NULL,updated_by=$4,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 RETURNING *`,
                [old.id, data.title, JSON.stringify(data), actor],
              )
            ).rows[0];
          }
          return (
            await c.query(
              `INSERT INTO enab.b2b_policy(title,data,created_by) VALUES($1,$2,$3) RETURNING *`,
              [data.title, JSON.stringify(data), actor],
            )
          ).rows[0];
        },
      );
    });
  }
  policyAction(actor: string, id: string, raw: unknown) {
    const b = validate(b2bAction, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return portalCommand(
        c,
        "b2b_command",
        actor,
        b.requestKey,
        { method: "policy-action", id, ...b },
        async () => {
          await this.policyLock(c, id, true);
          const p = await this.row(c, "b2b_policy", id, true);
          if (p.revision !== b.revision)
            throw new ConflictException("Phiên bản đã đổi.");
          const next: Record<string, Record<string, string>> = {
            draft: { submit: "submitted" },
            needs_info: { submit: "submitted" },
            submitted: {
              approve: "approved",
              reject: "rejected",
              supplement: "needs_info",
            },
            approved: { publish: "active" },
            active: { hide: "hidden" },
            hidden: { submit: "submitted" },
          };
          const status = next[p.status]?.[b.action];
          if (!status)
            throw new ConflictException("Thao tác không phù hợp trạng thái.");
          if (
            ["approve", "reject", "supplement"].includes(b.action) &&
            [p.created_by, p.updated_by, p.submitted_by].includes(actor)
          )
            throw new ForbiddenException("Không tự duyệt chính sách.");
          if (status === "active" && !p.reviewed_by)
            throw new ConflictException("Chưa được duyệt độc lập.");
          const r = (
            await c.query(
              `UPDATE enab.b2b_policy SET status=$2,revision=revision+1,submitted_by=CASE WHEN $3='submit' THEN $4 ELSE submitted_by END,reviewed_by=CASE WHEN $3='approve' THEN $4 ELSE reviewed_by END,reason=$5,updated_at=clock_timestamp() WHERE id=$1 RETURNING *`,
              [p.id, status, b.action, actor, b.reason],
            )
          ).rows[0];
          await this.ctx.audit(
            c,
            actor,
            "b2b_policy",
            p.id,
            "b2b.policy." + status,
            { reason: b.reason, revision: r.revision },
          );
          return r;
        },
      );
    });
  }
  assessment(actor: string, raw: unknown) {
    const b = validate(b2bSave, raw),
      d = validate(b2bAssessmentInput, b.data);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.shop(c, actor, d.shopId, "listing.submit", true);
      return portalCommand(
        c,
        "b2b_command",
        actor,
        b.requestKey,
        { method: "assessment", data: d },
        async () => {
          const skus = await c.query(
            `SELECT id FROM enab.sku WHERE id=ANY($1::uuid[]) AND shop_id=$2 AND active FOR SHARE`,
            [d.skuIds, d.shopId],
          );
          if (skus.rowCount !== new Set(d.skuIds).size)
            throw new ConflictException(
              "SKU không thuộc gian hàng hoặc đã khóa.",
            );
          return (
            await c.query(
              `INSERT INTO enab.b2b_assessment(shop_id,capability,sku_ids,data,submitted_by) VALUES($1,$2,$3,$4,$5) RETURNING *`,
              [d.shopId, d.capability, d.skuIds, JSON.stringify(d), actor],
            )
          ).rows[0];
        },
      );
    });
  }
  private async signedCommitment(c: PoolClient, id: string) {
    await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      "b2b-commitment:" + this.ctx.id(id),
    ]);
    if (
      !(await c.query("SELECT to_regclass('enab.admin_case') AS ready")).rows[0]
        ?.ready
    )
      return;
    return (
      await c.query(
        "SELECT id,status FROM enab.admin_case WHERE screen='b2b-commitments' AND data->>'assessmentId'=$1 ORDER BY created_at DESC LIMIT 1",
        [this.ctx.id(id)],
      )
    ).rows[0];
  }
  gate(actor: string, id: string, raw: unknown) {
    const b = validate(b2bGateInput, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return portalCommand(
        c,
        "b2b_command",
        actor,
        b.requestKey,
        { method: "gate", id, ...b },
        async () => {
          const signed =
            b.gate === "commitment" && (await this.signedCommitment(c, id));
          const a = await this.row(c, "b2b_assessment", id, true);
          await this.independent(c, actor, a.shop_id, a.submitted_by);
          if (
            a.revision !== b.revision ||
            !["submitted", "needs_info"].includes(a.status)
          )
            throw new ConflictException("Hồ sơ đã thay đổi hoặc đã chốt.");
          if (
            b.gate === "commitment" &&
            (signed || a.gates?.commitment?.commitment)
          )
            throw new ConflictException(
              "Hãy duyệt cam kết đã ký tại màn Cam kết B2B.",
            );
          const gates = {
            ...a.gates,
            [b.gate]: {
              result: b.result,
              evidence: b.evidence,
              reviewedBy: actor,
              at: new Date().toISOString(),
            },
          };
          const status = b.result === "needs_info" ? "needs_info" : "submitted";
          const r = (
            await c.query(
              `UPDATE enab.b2b_assessment SET gates=$2,status=$3,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 RETURNING *`,
              [a.id, JSON.stringify(gates), status],
            )
          ).rows[0];
          await this.ctx.audit(
            c,
            actor,
            "b2b_assessment",
            a.id,
            "b2b.gate." + b.gate,
            { result: b.result, evidence: b.evidence },
          );
          return r;
        },
      );
    });
  }
  grant(actor: string, raw: unknown) {
    const b = validate(b2bGrantInput, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return portalCommand(
        c,
        "b2b_command",
        actor,
        b.requestKey,
        { method: "grant", ...b },
        async () => {
          const signed = await this.signedCommitment(c, b.assessmentId);
          const a = await this.row(c, "b2b_assessment", b.assessmentId, true);
          if (
            signed &&
            (signed.status !== "approved" ||
              signed.id !== a.gates.commitment?.commitment)
          )
            throw new ConflictException("Cam kết mới nhất chưa được duyệt.");
          await this.independent(c, actor, a.shop_id, a.submitted_by);
          if (a.status !== "submitted")
            throw new ConflictException(
              "Chỉ cấp Pilot cho hồ sơ đang chờ duyệt.",
            );
          await this.validShop(c, a.shop_id);
          await this.policyLock(c, b.policyId);
          const policy = await this.row(c, "b2b_policy", b.policyId);
          if (policy.status !== "active")
            throw new ConflictException(
              "Ngưỡng đề xuất còn ở nháp; chưa thể cấp Pilot.",
            );
          if (
            !["performance", "identity", "capacity", "commitment"].every(
              (k) => a.gates[k]?.result === "pass",
            )
          )
            throw new ConflictException(
              "Cả 4 Gate phải Pass với minh chứng riêng.",
            );
          if (
            a.gates.commitment?.expiresAt &&
            Date.parse(a.gates.commitment.expiresAt) < Date.parse(b.expiresAt)
          )
            throw new ConflictException(
              "Hạn Pilot không được vượt hạn cam kết.",
            );
          if (Date.parse(b.expiresAt) <= Date.now())
            throw new ConflictException("Hạn quyền phải nằm trong tương lai.");
          if (
            !(
              await c.query(
                `SELECT id FROM enab.payout_account WHERE shop_id=$1 AND verified_at IS NOT NULL LIMIT 1`,
                [a.shop_id],
              )
            ).rowCount
          )
            throw new ConflictException(
              "Gian hàng chưa có tài khoản nhận tiền.",
            );
          const skus = await c.query(
            `SELECT id FROM enab.sku WHERE id=ANY($1::uuid[]) AND shop_id=$2 AND active`,
            [a.sku_ids, a.shop_id],
          );
          if (skus.rowCount !== a.sku_ids.length)
            throw new ConflictException(
              "Có SKU đã khóa hoặc không còn đúng shop.",
            );
          const g = (
            await c.query(
              `INSERT INTO enab.b2b_grant(assessment_id,shop_id,policy_id,capability,sku_ids,expires_at,granted_by,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
              [
                a.id,
                a.shop_id,
                policy.id,
                a.capability,
                a.sku_ids,
                b.expiresAt,
                actor,
                b.reason,
              ],
            )
          ).rows[0];
          await c.query(
            `UPDATE enab.b2b_assessment SET status='approved',revision=revision+1 WHERE id=$1`,
            [a.id],
          );
          await this.ctx.audit(c, actor, "b2b_grant", g.id, "b2b.grant.pilot", {
            reason: b.reason,
            assessment: a.id,
            policy: policy.id,
          });
          return g;
        },
      );
    });
  }
  grantAction(actor: string, id: string, raw: unknown) {
    const b = validate(b2bAction, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return portalCommand(
        c,
        "b2b_command",
        actor,
        b.requestKey,
        { method: "grant-action", id, ...b },
        async () => {
          return this.changeGrant(c, actor, id, b);
        },
      );
    });
  }
  async changeGrant(
    c: PoolClient,
    actor: string,
    id: string,
    b: { revision: number; reason: string; action: string },
  ) {
    await this.ctx.require(c, actor, manage);
    await this.grantLock(c, id, true);
    const g = await this.row(c, "b2b_grant", id, true);
    await this.independent(c, actor, g.shop_id);
    if (g.revision !== b.revision)
      throw new ConflictException("Quyền đã thay đổi.");
    const status =
      b.action === "revoke"
        ? "revoked"
        : b.action === "restrict" && ["active", "pilot"].includes(g.status)
          ? "restricted"
          : b.action === "suspend" && g.status !== "revoked"
            ? "suspended"
            : b.action === "restore"
              ? "pilot"
              : null;
    if (!status)
      throw new ConflictException("Không có thao tác cấp Active tự động.");
    if (status === "pilot") {
      if (!["suspended", "restricted", "revoked"].includes(g.status))
        throw new ConflictException(
          "Chỉ khôi phục quyền đã dừng hoặc bị hạn chế.",
        );
      await this.validShop(c, g.shop_id);
      if (
        (await c.query("SELECT to_regclass('enab.b2b_pause') AS ready")).rows[0]
          ?.ready &&
        (
          await c.query(
            "SELECT grant_id FROM enab.b2b_pause WHERE grant_id=$1",
            [g.id],
          )
        ).rowCount
      )
        throw new ConflictException(
          "Cần xử lý đề nghị tự nguyện dừng trước khi khôi phục.",
        );
      const a = await this.row(c, "b2b_assessment", g.assessment_id),
        p = await this.row(c, "b2b_policy", g.policy_id);
      if (
        p.status !== "active" ||
        (a.gates.commitment?.expiresAt &&
          Date.parse(a.gates.commitment.expiresAt) <
            Date.parse(g.expires_at)) ||
        Date.parse(g.expires_at) <= Date.now() ||
        !["performance", "identity", "capacity", "commitment"].every(
          (k) => a.gates[k]?.result === "pass",
        )
      )
        throw new ConflictException("Chưa đủ điều kiện phục hồi Pilot.");
    }
    await c.query(
      `UPDATE enab.b2b_grant SET status=$2,revision=revision+1,reason=$3 WHERE id=$1`,
      [g.id, status, b.reason],
    );
    if (status !== "pilot")
      await c.query(
        `UPDATE enab.b2b_offer SET status='hidden',revision=revision+1,updated_at=clock_timestamp() WHERE grant_id=$1 AND status='approved'`,
        [g.id],
      );
    await this.ctx.audit(c, actor, "b2b_grant", g.id, "b2b.grant." + status, {
      reason: b.reason,
    });
    return { id: g.id, status };
  }
  offer(actor: string, raw: unknown) {
    const d = validate(b2bOfferInput, raw);
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "b2b_command",
        actor,
        d.requestKey,
        { method: "offer", ...d },
        async () => {
          const { g } = await this.validGrant(c, d.grantId);
          await this.ctx.require(c, actor, "listing.submit", g.shop_id);
          if (!g.sku_ids.includes(d.skuId))
            throw new ConflictException("SKU ngoài capability được cấp.");
          const a = await this.row(c, "b2b_assessment", g.assessment_id);
          if (
            d.moq < a.data.moq ||
            d.maxLot > a.data.maxLot ||
            d.leadDays < a.data.leadDays
          )
            throw new ConflictException(
              "Offer vượt phạm vi MOQ/lô/lead time được duyệt.",
            );
          return (
            await c.query(
              `INSERT INTO enab.b2b_offer(grant_id,shop_id,sku_id,price,moq,max_lot,lead_days,submitted_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
              [
                g.id,
                g.shop_id,
                d.skuId,
                d.price,
                d.moq,
                d.maxLot,
                d.leadDays,
                actor,
              ],
            )
          ).rows[0];
        },
      ),
    );
  }
  offerAction(actor: string, id: string, raw: unknown) {
    const b = validate(b2bAction, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return portalCommand(
        c,
        "b2b_command",
        actor,
        b.requestKey,
        { method: "offer-action", id, ...b },
        async () => {
          const hint = await this.row(c, "b2b_offer", id);
          await this.grantLock(c, hint.grant_id);
          const o = await this.row(c, "b2b_offer", id, true);
          await this.independent(c, actor, o.shop_id, o.submitted_by);
          if (o.revision !== b.revision)
            throw new ConflictException("Offer đã thay đổi.");
          const status = (
            {
              approve: "approved",
              reject: "rejected",
              supplement: "needs_info",
              hide: "hidden",
            } as Record<string, string>
          )[b.action];
          if (
            !status ||
            (b.action !== "hide" && o.status !== "submitted") ||
            (b.action === "hide" && o.status !== "approved")
          )
            throw new ConflictException("Trạng thái Offer không phù hợp.");
          if (status === "approved") {
            const { g } = await this.validGrant(c, o.grant_id);
            if (
              !g.sku_ids.includes(o.sku_id) ||
              (
                await c.query(
                  `SELECT 1 FROM enab.sku WHERE id=$1 AND shop_id=$2 AND active`,
                  [o.sku_id, o.shop_id],
                )
              ).rowCount !== 1
            )
              throw new ConflictException("SKU không còn đủ điều kiện.");
          }
          await c.query(
            `UPDATE enab.b2b_offer SET status=$2,reviewed_by=$3,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1`,
            [o.id, status, actor],
          );
          await this.ctx.audit(
            c,
            actor,
            "b2b_offer",
            o.id,
            "b2b.offer." + status,
            { reason: b.reason },
          );
          return { id: o.id, status };
        },
      );
    });
  }
  rfq(actor: string, raw: unknown) {
    const d = validate(b2bRfqInput, raw);
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "b2b_command",
        actor,
        d.requestKey,
        { method: "rfq", ...d },
        async () => {
          if (Date.parse(d.deadline) <= Date.now())
            throw new ConflictException("Hạn giao phải nằm trong tương lai.");
          if (
            d.skuId &&
            !(
              await c.query(`SELECT id FROM enab.sku WHERE id=$1 AND active`, [
                d.skuId,
              ])
            ).rowCount
          )
            throw new ConflictException("SKU không còn nhận yêu cầu.");
          return (
            await c.query(
              `INSERT INTO enab.b2b_rfq(buyer_id,title,data,sku_id,quantity,deadline) VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
              [
                actor,
                d.title,
                JSON.stringify(d),
                d.skuId,
                d.quantity,
                d.deadline,
              ],
            )
          ).rows[0];
        },
      ),
    );
  }
  quote(actor: string, raw: unknown) {
    const d = validate(b2bQuoteInput, raw);
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "b2b_command",
        actor,
        d.requestKey,
        { method: "quote", ...d },
        async () => {
          await c.query(
            `SELECT pg_advisory_xact_lock(hashtextextended($1,0))`,
            ["b2b-rfq:" + d.rfqId],
          );
          const r = await this.row(c, "b2b_rfq", d.rfqId),
            o = await this.row(c, "b2b_offer", d.offerId);
          await this.ctx.require(c, actor, "listing.submit", o.shop_id);
          await this.validGrant(c, o.grant_id);
          if (r.buyer_id === actor)
            throw new ForbiddenException(
              "Không báo giá cho yêu cầu mua của chính mình.",
            );
          if (
            r.status !== "open" ||
            Date.parse(r.deadline) <= Date.now() ||
            o.status !== "approved"
          )
            throw new ConflictException("RFQ hoặc Offer không còn hợp lệ.");
          if (
            (r.sku_id && r.sku_id !== o.sku_id) ||
            r.quantity < o.moq ||
            r.quantity > o.max_lot
          )
            throw new ConflictException(
              "SKU hoặc số lượng ngoài phạm vi Offer.",
            );
          if (
            Date.parse(d.expiresAt) <= Date.now() ||
            Date.parse(d.expiresAt) >= Date.parse(d.deliveryAt) ||
            Date.parse(d.paymentDueAt) <= Date.parse(d.expiresAt) ||
            Date.parse(d.paymentDueAt) > Date.parse(d.deliveryAt) ||
            Date.parse(d.deliveryAt) > Date.parse(r.deadline) ||
            Date.parse(d.deliveryAt) < Date.now() + o.lead_days * 86400000
          )
            throw new ConflictException(
              "Hạn báo giá, lead time hoặc ngày giao không phù hợp.",
            );
          if (
            !Number.isSafeInteger(Number(r.quantity) * d.unitPrice + d.shipping)
          )
            throw new ConflictException("Tổng tiền vượt giới hạn.");
          const version = Number(
            (
              await c.query(
                `SELECT coalesce(max(version),0)+1 AS version FROM enab.b2b_quote WHERE rfq_id=$1 AND shop_id=$2`,
                [r.id, o.shop_id],
              )
            ).rows[0].version,
          );
          await c.query(
            `UPDATE enab.b2b_quote SET status='superseded' WHERE rfq_id=$1 AND shop_id=$2 AND status IN('sent','revision_requested')`,
            [r.id, o.shop_id],
          );
          return (
            await c.query(
              `INSERT INTO enab.b2b_quote(rfq_id,offer_id,shop_id,version,quantity,unit_price,shipping,expires_at,delivery_at,payment_due_at,terms,submitted_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
              [
                r.id,
                o.id,
                o.shop_id,
                version,
                r.quantity,
                d.unitPrice,
                d.shipping,
                d.expiresAt,
                d.deliveryAt,
                d.paymentDueAt,
                d.terms,
                actor,
              ],
            )
          ).rows[0];
        },
      ),
    );
  }
  respond(actor: string, id: string, raw: unknown) {
    const b = validate(
      z
        .object({
          action: z.enum(["accept", "request_revision", "reject"]),
          reason: z.string().trim().min(1).max(2000),
          requestKey: z.uuid(),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "b2b_command",
        actor,
        b.requestKey,
        { method: "quote-response", id, ...b },
        async () => {
          const quote = await this.row(c, "b2b_quote", id);
          await c.query(
            `SELECT pg_advisory_xact_lock(hashtextextended($1,0))`,
            ["b2b-rfq:" + quote.rfq_id],
          );
          const r = await this.row(c, "b2b_rfq", quote.rfq_id, true),
            q = await this.row(c, "b2b_quote", id, true);
          if (r.buyer_id !== actor)
            throw new NotFoundException("Không tìm thấy báo giá của bạn.");
          if (
            q.status !== "sent" ||
            r.status !== "open" ||
            Date.parse(q.expires_at) <= Date.now() ||
            !Number.isFinite(Date.parse(q.payment_due_at)) ||
            Date.parse(q.payment_due_at) <= Date.now() ||
            Date.parse(r.deadline) <= Date.now()
          )
            throw new ConflictException("Báo giá hoặc RFQ đã hết hiệu lực.");
          if (b.action !== "accept") {
            const status =
              b.action === "reject" ? "rejected" : "revision_requested";
            await c.query(`UPDATE enab.b2b_quote SET status=$2 WHERE id=$1`, [
              q.id,
              status,
            ]);
            await this.ctx.audit(
              c,
              actor,
              "b2b_quote",
              q.id,
              "b2b.quote." + status,
              { reason: b.reason },
            );
            return { id: q.id, status };
          }
          const hint = await this.row(c, "b2b_offer", q.offer_id),
            { g, p } = await this.validGrant(c, hint.grant_id, true),
            o = await this.row(c, "b2b_offer", q.offer_id),
            shop = await this.validShop(c, o.shop_id);
          if (shop.owner_id === actor)
            throw new ForbiddenException(
              "Không tự giao dịch với gian hàng của mình.",
            );
          if (
            o.status !== "approved" ||
            q.quantity < o.moq ||
            q.quantity > o.max_lot ||
            !g.sku_ids.includes(o.sku_id)
          )
            throw new ConflictException(
              "Offer không còn đúng phạm vi được cấp.",
            );
          const open = Number(
            (
              await c.query(`SELECT enab.b2b_open_order_count($1) AS count`, [
                g.id,
              ])
            ).rows[0].count,
          );
          if (
            open >= p.data.maxOpenOrders ||
            Number(q.total) > p.data.maxOrderValue
          )
            throw new ConflictException("Vượt hạn mức Pilot/capability.");
          const k = (
            await c.query(
              `SELECT id,code,active,stock,held FROM enab.sku WHERE id=$1 AND shop_id=$2 FOR UPDATE`,
              [o.sku_id, o.shop_id],
            )
          ).rows[0];
          if (!k?.active || k.stock - k.held < q.quantity)
            throw new ConflictException("Tồn khả dụng không đủ để giữ chỗ.");
          const order = (
            await c.query(
              `INSERT INTO enab.b2b_order(quote_id,rfq_id,buyer_id,shop_id,sku_id,quantity,snapshot,total,payment_due_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
              [
                q.id,
                r.id,
                actor,
                o.shop_id,
                k.id,
                q.quantity,
                JSON.stringify({
                  quote: q,
                  offer: o,
                  grantId: g.id,
                  policyId: p.id,
                  shopName: shop.name,
                  sku: k.code,
                  buyerConfirmedBy: actor,
                  sellerConfirmedBy: q.submitted_by,
                }),
                q.total,
                q.payment_due_at,
              ],
            )
          ).rows[0];
          await c.query(`UPDATE enab.sku SET held=held+$2 WHERE id=$1`, [
            k.id,
            q.quantity,
          ]);
          await c.query(
            `INSERT INTO enab.b2b_reservation(order_id,sku_id,quantity,expires_at) VALUES($1,$2,$3,$4)`,
            [order.id, k.id, q.quantity, q.payment_due_at],
          );
          await c.query(
            `UPDATE enab.b2b_quote SET status='accepted' WHERE id=$1`,
            [q.id],
          );
          await c.query(
            `UPDATE enab.b2b_rfq SET status='accepted',revision=revision+1 WHERE id=$1`,
            [r.id],
          );
          await c.query(
            `INSERT INTO enab.inventory_event(sku_id,actor_id,event_key,action,stock_delta,held_delta,reason) VALUES($1,$2,$3,'hold',0,$4,'Xác nhận đơn B2B')`,
            [k.id, actor, "b2b-hold:" + order.id, q.quantity],
          );
          await this.ctx.audit(
            c,
            actor,
            "b2b_order",
            order.id,
            "b2b.order.created",
            { quoteId: q.id, reason: b.reason },
          );
          return order;
        },
      ),
    );
  }
  listMine(actor: string) {
    return this.ctx.tx(actor, async (c) => ({
      rfqs: (
        await c.query(
          `SELECT * FROM enab.b2b_rfq WHERE buyer_id=$1 ORDER BY created_at DESC LIMIT 100`,
          [actor],
        )
      ).rows,
      quotes: (
        await c.query(
          `SELECT q.* FROM enab.b2b_quote q JOIN enab.b2b_rfq r ON r.id=q.rfq_id WHERE r.buyer_id=$1 OR enab.has_permission($1,'listing.submit',q.shop_id) ORDER BY q.created_at DESC LIMIT 100`,
          [actor],
        )
      ).rows,
      orders: (
        await c.query(
          `SELECT * FROM enab.b2b_order WHERE buyer_id=$1 OR enab.has_permission($1,'listing.submit',shop_id) ORDER BY created_at DESC LIMIT 100`,
          [actor],
        )
      ).rows,
    }));
  }
  private async releaseHold(
    c: PoolClient,
    actor: string,
    orderId: string,
    reason: string,
  ) {
    const hold = (
      await c.query(
        `SELECT * FROM enab.b2b_reservation WHERE order_id=$1 FOR UPDATE`,
        [orderId],
      )
    ).rows[0];
    if (!hold || !["held", "released"].includes(hold.status))
      throw new ConflictException(
        "Cần đối soát bản ghi giữ tồn trước khi hủy đơn.",
      );
    if (hold.status === "held") {
      const k = (
        await c.query(`SELECT held FROM enab.sku WHERE id=$1 FOR UPDATE`, [
          hold.sku_id,
        ])
      ).rows[0];
      if (!k || k.held < hold.quantity)
        throw new ConflictException(
          "Cần đối soát lại phần giữ tồn trước khi hủy.",
        );
      await c.query(`UPDATE enab.sku SET held=held-$2 WHERE id=$1`, [
        hold.sku_id,
        hold.quantity,
      ]);
      await c.query(
        `UPDATE enab.b2b_reservation SET status='released' WHERE order_id=$1`,
        [orderId],
      );
      await c.query(
        `INSERT INTO enab.inventory_event(sku_id,actor_id,event_key,action,stock_delta,held_delta,reason) VALUES($1,$2,$3,'release',0,$4,$5)`,
        [hold.sku_id, actor, "b2b-release:" + orderId, -hold.quantity, reason],
      );
    }
  }
  expire(actor: string) {
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      const due = (
        await c.query(
          `SELECT id FROM enab.b2b_order WHERE status='unpaid' AND payment_due_at<=clock_timestamp() ORDER BY sku_id,id LIMIT 20 FOR UPDATE SKIP LOCKED`,
        )
      ).rows;
      for (const order of due) {
        const reason =
          "Hết thời hạn thanh toán; tự động đóng đơn chưa thanh toán và hoàn giữ tồn.";
        await this.releaseHold(c, actor, order.id, reason);
        await c.query(
          `UPDATE enab.b2b_order SET status='cancelled' WHERE id=$1 AND status='unpaid'`,
          [order.id],
        );
        await this.ctx.audit(
          c,
          actor,
          "b2b_order",
          order.id,
          "b2b.order.expired",
          { reason },
        );
      }
      return { expired: due.length };
    });
  }
  cancel(actor: string, id: string, raw: unknown) {
    const b = validate(
      z
        .object({
          reason: z.string().trim().min(10).max(1000),
          requestKey: z.uuid(),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "b2b_command",
        actor,
        b.requestKey,
        { method: "cancel-unpaid", id, ...b },
        async () => {
          const o = await this.row(c, "b2b_order", id, true);
          if (
            o.buyer_id !== actor &&
            !(await this.ctx.permission(c, actor, "listing.submit", o.shop_id))
          )
            throw new NotFoundException("Không có đơn B2B của bạn.");
          if (o.status === "cancelled")
            return { id: o.id, status: "cancelled" };
          if (o.status !== "unpaid")
            throw new ConflictException(
              "Đơn đã bắt đầu xử lý; cần gửi yêu cầu hậu mãi.",
            );
          await this.releaseHold(c, actor, o.id, b.reason);
          await c.query(
            `UPDATE enab.b2b_order SET status='cancelled' WHERE id=$1`,
            [o.id],
          );
          await this.ctx.audit(
            c,
            actor,
            "b2b_order",
            o.id,
            "b2b.order.cancelled",
            { reason: b.reason },
          );
          return { id: o.id, status: "cancelled" };
        },
      ),
    );
  }
}
