import { ConflictException, ForbiddenException } from "@nestjs/common";
import { z } from "zod";
import { caseCommand, type CaseRow } from "@enab/shared/admin";
import { WorkspaceContext, type Client } from "../workspace/context";
import { B2BService } from "../b2b/service";
import { AdminCatalog } from "./catalog";
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new ConflictException(message);
}
export async function applyCaseRules(
  ctx: WorkspaceContext,
  c: Client,
  actor: string,
  b: z.infer<typeof caseCommand>,
  old: CaseRow | undefined,
  d: Record<string, any>,
) {
  const { screen, action } = b,
    create = action === "create";
  const one = async (sql: string, args: unknown[] = []) =>
    (await c.query(sql, args)).rows[0];
  if (
    d.expiresAt &&
    ["create", "resubmit", "accept", "approve"].includes(action)
  )
    check(Date.parse(d.expiresAt) > Date.now(), "Thời hạn phải còn hiệu lực.");
  if (action === "resubmit" && old)
    for (const key of ["assessmentId", "claimId"])
      if (old.data[key])
        check(
          d[key] === old.data[key],
          "Không được thay đổi đối tượng của hồ sơ.",
        );
  if (screen === "support-teams" && action === "lock" && old) {
    const booking = await one(
      `SELECT 1 FROM enab.admin_case WHERE screen='physical'
       AND status IN ('assigned','scheduled','confirmed','processing')
       AND data->>'teamId'=$1 LIMIT 1`,
      [old.id],
    );
    check(!booking, "Đội còn lịch hỗ trợ. Hãy xử lý lịch trước khi khóa.");
  }
  if (screen === "physical") {
    if (create) await ctx.shop(c, actor, d.shopId, "shop.edit");
    if (["create", "appointment", "accept"].includes(action))
      check(Date.parse(d.appointment) > Date.now(), "Đã qua thời gian hẹn.");
    if (action === "accept")
      check(d.teamId && d.team, "Chưa có đội phụ trách.");
    if (["assign", "appointment", "work"].includes(action)) {
      const team = await one(
        "SELECT title,data FROM enab.admin_case WHERE screen='support-teams' AND status='active' AND id=$1 FOR SHARE",
        [d.teamId],
      );
      check(
        team &&
          team.data.service === d.service &&
          team.data.region.trim().toLowerCase() ===
            d.region.trim().toLowerCase(),
        "Đội đang hoạt động phải phục vụ đúng dịch vụ và khu vực.",
      );
      d.team = team.title;
      if (action === "work")
        check(
          d.agreement === true && Date.parse(d.appointment) <= Date.now(),
          "Cần khách xác nhận chi phí và đến lịch hẹn.",
        );
    }
  }
  if (screen === "violations" || screen === "ai-photo") {
    const p = await one(
      "SELECT id,status,shop_id,workspace_revision FROM enab.product WHERE id=$1" +
        (action === "revoke" ? " FOR UPDATE" : ""),
      [d.productId],
    );
    check(
      p && (create ? p.status === "live" : p.status !== "draft"),
      "Sản phẩm chưa được phát hành.",
    );
    if (create) d.productRevision = p.workspace_revision;
    if (action === "revoke") {
      await new AdminCatalog(ctx).independent(c, actor, p.shop_id);
      check(
        p.status === "live" && p.workspace_revision === d.productRevision,
        "Phiên bản đã thay đổi, cần đối chiếu lại.",
      );
      await c.query(
        "UPDATE enab.product SET status='stopped',workspace_revision=workspace_revision+1 WHERE id=$1",
        [p.id],
      );
      await ctx.audit(c, actor, "product", p.id, "admin.product.stopped", {
        case: old?.id,
        reason: b.reason,
      });
    }
    if (screen === "ai-photo" && action === "retry") {
      const r = await one(
        `SELECT count(*) AS photos,count(*) FILTER(WHERE nullif(trim(i.alt),'') IS NULL) AS missing FROM enab.listing_image i WHERE i.listing_id=(SELECT id FROM enab.listing WHERE product_id=$1 AND status='approved' ORDER BY version DESC LIMIT 1)`,
        [p.id],
      );
      d.summary =
        r.photos +
        " ảnh, " +
        r.missing +
        " ảnh thiếu mô tả. Kiểm tra nội bộ, 0 đồng.";
    }
  }
  if (screen === "b2b-invitations") {
    if (action === "expire")
      check(Date.parse(d.expiresAt) <= Date.now(), "Lời mời chưa hết hạn.");
    const shop = await one(
      "SELECT owner_id,name,status FROM enab.shop WHERE id=$1 FOR UPDATE",
      [d.shopId],
    );
    check(
      shop &&
        (!["create", "accept"].includes(action) || shop.status === "active"),
      "Gian hàng không hoạt động.",
    );
    if (create) {
      await new AdminCatalog(ctx).independent(c, actor, d.shopId);
      check(
        !(await one(
          "SELECT id FROM enab.admin_case WHERE screen='b2b-invitations' AND data->>'shopId'=$1 AND (status='sent' OR (status='declined' AND (data->>'expiresAt')::timestamptz>now()))",
          [d.shopId],
        )),
        "Trùng lời mời hoặc vẫn trong kỳ đã từ chối.",
      );
      d.shopName = shop.name;
      return shop.owner_id as string;
    }
    if (action !== "expire")
      check(
        shop.owner_id === actor && Date.parse(d.expiresAt) > Date.now(),
        "Lời mời đã hết hạn hoặc đổi chủ.",
      );
  }
  if (screen === "b2b-commitments") {
    await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      "b2b-commitment:" + d.assessmentId,
    ]);
    const assessment = await one(
      "SELECT * FROM enab.b2b_assessment WHERE id=$1",
      [d.assessmentId],
    );
    check(
      assessment &&
        (action === "revoke" ||
          ["submitted", "needs_info"].includes(assessment.status)),
      "Hồ sơ không còn chờ duyệt.",
    );
    if (create || action === "resubmit") {
      const s = await ctx.shop(c, actor, assessment.shop_id, "listing.submit");
      if (s.owner_id !== actor || actor !== assessment.submitted_by)
        throw new ForbiddenException("Chỉ chủ gian hàng nộp hồ sơ được ký.");
      d.signedAt = new Date().toISOString();
    } else {
      await new AdminCatalog(ctx).independent(c, actor, assessment.shop_id);
      check(
        action === "revoke" ||
          (await one(
            "SELECT id FROM enab.shop WHERE id=$1 AND status='active' AND owner_id=$2",
            [assessment.shop_id, old?.subject_id],
          )),
        "Không khớp chủ thể ký.",
      );
      const result =
        action === "approve"
          ? "pass"
          : action === "supplement"
            ? "needs_info"
            : "fail";
      const gate = {
        result,
        evidence: d.signature,
        reviewedBy: actor,
        at: new Date().toISOString(),
        commitment: old?.id,
        expiresAt: d.expiresAt,
      };
      const changed = await c.query(
        `UPDATE enab.b2b_assessment SET gates=jsonb_set(gates,'{commitment}',$2::jsonb),revision=revision+1,updated_at=now(),
       status=CASE WHEN status='approved' THEN status WHEN $3 THEN 'needs_info' ELSE 'submitted' END WHERE id=$1 AND revision=$4`,
        [
          assessment.id,
          JSON.stringify(gate),
          result !== "pass",
          assessment.revision,
        ],
      );
      check(changed.rowCount, "Hồ sơ vừa thay đổi.");
      if (action === "revoke") {
        const g = await one(
          "SELECT id,revision FROM enab.b2b_grant WHERE assessment_id=$1 AND status IN ('pilot','active','restricted')",
          [assessment.id],
        );
        if (g)
          await new B2BService(ctx).changeGrant(c, actor, g.id, {
            action: "suspend",
            revision: g.revision,
            reason: b.reason,
          });
      }
    }
  }
  if (screen === "b2b-review-cases") {
    if (create)
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        "b2b-grant:" + d.grantId,
      ]);
    const g = await one(
      "SELECT g.*,s.owner_id FROM enab.b2b_grant g JOIN enab.shop s ON s.id=g.shop_id WHERE g.id=$1",
      [d.grantId],
    );
    check(g, "Không tìm thấy quyền cung ứng.");
    if (create) {
      if (g.owner_id !== actor)
        throw new ForbiddenException("Chỉ chủ gian hàng được yêu cầu.");
      d.grantRevision = g.revision;
      if (d.type === "Tự nguyện dừng") {
        check(
          ["active", "pilot", "restricted"].includes(g.status),
          "Quyền đã dừng hoặc thu hồi.",
        );
        await c.query(
          "INSERT INTO enab.b2b_pause(grant_id,requested_by) VALUES($1,$2)",
          [g.id, actor],
        );
      }
    } else {
      await new AdminCatalog(ctx).independent(c, actor, g.shop_id);
      if (action === "resolve" || action === "reject") {
        check(
          d.type !== "Tự nguyện dừng" ||
            ["Tạm dừng", "Thu hồi"].includes(d.decision),
          "Cần ghi nhận yêu cầu tự nguyện dừng.",
        );
        const transition: Record<string, string> = {
          "Hạn chế": "restrict",
          "Tạm dừng": "suspend",
          "Thu hồi": "revoke",
          "Khôi phục Pilot": "restore",
        };
        const alreadyStopped =
          d.type === "Tự nguyện dừng" &&
          ["suspended", "revoked"].includes(g.status);
        if (transition[d.decision] && !alreadyStopped)
          await new B2BService(ctx).changeGrant(c, actor, g.id, {
            action: transition[d.decision],
            revision: d.grantRevision,
            reason: b.reason,
          });
        else
          await ctx.audit(c, actor, "b2b_grant", g.id, "b2b.grant.review", {
            decision: d.decision ?? action,
            reason: b.reason,
          });
        if (d.type === "Tự nguyện dừng")
          await c.query("DELETE FROM enab.b2b_pause WHERE grant_id=$1", [g.id]);
      }
    }
  }
  if (screen === "beneficiaries" && action !== "withdraw") {
    const claim = await one(
      `SELECT x.id FROM enab.claim x JOIN enab.shop s ON s.id=x.shop_id WHERE x.id=$1 AND s.owner_id=$2 AND x.status='approved' AND x.withdrawn_at IS NULL AND (x.valid_until IS NULL OR x.valid_until>=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)`,
      [d.claimId, old?.subject_id ?? actor],
    );
    check(
      claim && d.agreement === true,
      "Cần xác minh và đồng thuận đúng chủ thể còn hạn.",
    );
  }
  if (screen.endsWith("-report") && action !== "hide") {
    check(d.from <= d.to, "Kỳ báo cáo không hợp lệ.");
    const range =
      "created_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AND created_at < (($2::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')";
    if (screen === "impact-report") {
      const r = await one(
        `SELECT count(DISTINCT subject_id)::int AS verified FROM enab.admin_case c WHERE screen='beneficiaries' AND status='approved' AND (data->>'expiresAt')::timestamptz>now() AND ${range} AND EXISTS(SELECT FROM enab.claim x JOIN enab.shop s ON s.id=x.shop_id WHERE s.owner_id=c.subject_id AND x.id=(c.data->>'claimId')::uuid AND x.status='approved' AND x.withdrawn_at IS NULL AND (x.valid_until IS NULL OR x.valid_until>=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date))`,
        [d.from, d.to],
      );
      d.summary =
        r.verified +
        " chủ thể đã xác minh và đồng thuận tại thời điểm tổng hợp";
    } else {
      const r = await one(
        `SELECT (SELECT count(*) FROM enab.sales_order WHERE ${range}) AS orders,(SELECT count(*) FROM enab.ticket WHERE workspace_managed AND ${range}) AS tickets,(SELECT count(*) FROM enab.ticket WHERE workspace_managed AND resolved_at<=due_at AND ${range}) AS met,(SELECT count(*) FROM enab.application WHERE status IN ('submitted','appealed') AND ${range}) AS pending`,
        [d.from, d.to],
      );
      d.summary =
        r.orders +
        " đơn · " +
        r.tickets +
        " phiếu · " +
        r.met +
        " đúng SLA · " +
        r.pending +
        " hồ sơ đang chờ";
    }
  }
  return undefined;
}
