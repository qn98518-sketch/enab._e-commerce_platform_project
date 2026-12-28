import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import {
  claimSubmission,
  reportSubmission,
  evidenceMimeType,
  evidenceSubmission,
  claimReview,
  reportReview,
  labelDefinitions,
  taskAssignment,
  verificationTaskType,
  type EvidenceMimeType,
} from "@enab/shared/verification";
import { consentSchema, idSchema } from "@enab/shared/account";
import { createAuthGuard, type AuthRequest } from "./auth-context";
import { validate } from "./account";
import { catalogMedia } from "./catalog-presentation";
import { publicSampleGroups } from "./sample-inclusion";
type Client = Pool | PoolClient;
function invalid(field: string, message: string): never {
  throw new BadRequestException({ message, fields: [{ field, message }] });
}
export function validEvidenceContent(
  mime: unknown,
  bytes: unknown,
): mime is EvidenceMimeType {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 2_097_152)
    return false;
  const parsed = evidenceMimeType.safeParse(mime);
  if (!parsed.success) return false;
  if (parsed.data === "application/pdf")
    return bytes.subarray(0, 5).toString("latin1") === "%PDF-";
  if (parsed.data === "image/png")
    return bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return (
    bytes.length > 3 &&
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes[2] === 255
  );
}
// Only resource metadata is available to dispatch; sensitive contents require assignment.
const reportOwnerSql = `(SELECT s.owner_id FROM enab.shop s WHERE s.id=CASE
 WHEN t.target_type='shop' THEN t.target_id
 WHEN t.target_type='sku' THEN (SELECT k.shop_id FROM enab.sku k WHERE k.id=t.target_id)
 WHEN t.target_type='claim' THEN (SELECT c.shop_id FROM enab.claim c WHERE c.id=t.target_id) END)`;
export const publicClaimsSql = `SELECT v.id,v.shop_id AS "shopId",v.sku_id AS "skuId",v.kind,c.public_summary AS summary,c.valid_from AS "validFrom",c.valid_until AS "validUntil" FROM enab.visible_claim v JOIN enab.claim c ON c.id=v.id WHERE (v.sku_id IS NULL OR EXISTS(SELECT FROM enab.catalog k WHERE k.id=v.sku_id))`;
export async function verificationPolicy(c: Client) {
  return (
    (
      await c.query(
        "SELECT id,version,title,body FROM enab.content WHERE kind='policy' AND slug='verification-publication-consent' AND published_at<=now() AND (ends_at IS NULL OR ends_at>now()) ORDER BY version DESC LIMIT 1",
      )
    ).rows[0] ?? null
  );
}
export function publicVerificationController(pool: Pool) {
  @Controller("verification")
  class PublicVerificationController {
    @Get("public") async publicData() {
      const claims = (await pool.query(publicClaimsSql)).rows;
      const shops = (
        await pool.query(
          `SELECT s.id,s.name,s.description,s.logo_key FROM enab.shop s WHERE s.status='active' AND EXISTS(SELECT FROM enab.visible_claim v WHERE v.shop_id=s.id AND v.sku_id IS NULL) ORDER BY s.name,s.id`,
        )
      ).rows.map((r) => {
        const logo = catalogMedia(
          r.logo_key,
          process.env.PRODUCT_IMAGE_BASE_URL,
        );
        return {
          id: r.id,
          name: r.name,
          description: r.description,
          ...(logo ? { logo } : {}),
        };
      });
      const sampleGroups = publicSampleGroups(
        (
          await pool.query(`
        SELECT s.id,s.name,(s.profile->>'is_sample'='true') AS is_sample,
          s.profile->'inclusion_preview' AS preview,
          (SELECT array_agg(coalesce(k.legacy_id,k.id::text)) FROM enab.catalog k WHERE k.shop_id=s.id) AS product_ids
        FROM enab.shop s WHERE s.status='active' AND s.profile->>'is_sample'='true'
          AND s.profile ? 'inclusion_preview'
      `)
        ).rows,
      );
      return {
        serverTime: new Date().toISOString(),
        labels: labelDefinitions,
        policy: await verificationPolicy(pool),
        claims,
        shops,
        sampleGroups,
      };
    }
  }
  return PublicVerificationController;
}
export function verificationController(pool: Pool) {
  async function permission(c: Client, actor: string, code = "claim.review") {
    return !!(
      await c.query("SELECT enab.has_permission($1,$2,NULL) AS ok", [
        actor,
        code,
      ])
    ).rows[0]?.ok;
  }
  async function reviewer(c: Client, actor: string) {
    if (!(await permission(c, actor)))
      throw new ForbiddenException("Bạn không có quyền xét duyệt xác minh.");
  }
  async function tx<T>(actor: string, work: (c: PoolClient) => Promise<T>) {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SELECT set_config('enab.actor_id',$1,true)", [actor]);
      if (
        !(
          await c.query(
            "SELECT id FROM enab.account WHERE id=$1 AND status='active' FOR UPDATE",
            [actor],
          )
        ).rowCount
      )
        throw new ForbiddenException("Tài khoản không còn hoạt động.");
      const result = await work(c);
      await c.query("COMMIT");
      return result;
    } catch (e) {
      await c.query("ROLLBACK");
      if ((e as { code?: string }).code === "23505")
        throw new ConflictException(
          "Đã có hồ sơ đang chờ cho cùng nhãn và phạm vi. Vui lòng tải lại.",
        );
      throw e;
    } finally {
      c.release();
    }
  }
  async function shop(c: Client, actor: string, id: string) {
    const row = (
      await c.query(
        `SELECT s.id,s.owner_id,a.subject_type,a.organization_name,a.registration_ref,
  (a.subject_type<>'representative' OR (a.authority_until>=current_date AND btrim(coalesce(a.authority_basis,''))<>'')) AS "authorityValid"
  FROM enab.shop s JOIN enab.application a ON a.id=s.application_id AND a.applicant_id=s.owner_id
  WHERE s.id=$1 AND s.owner_id=$2 AND s.status='active' AND a.status='approved'`,
        [id, actor],
      )
    ).rows[0];
    if (!row)
      throw new ForbiddenException(
        "Chỉ chủ gian hàng có hồ sơ bán hàng được duyệt mới được gửi yêu cầu.",
      );
    if (!row.authorityValid)
      throw new ForbiddenException(
        "Quyền đại diện đã hết hạn hoặc chưa đầy đủ.",
      );
    return row;
  }
  function inclusiveEligible(s: Record<string, unknown>) {
    return (
      ["organization", "representative"].includes(String(s.subject_type)) &&
      !!String(s.organization_name ?? "").trim() &&
      !!String(s.registration_ref ?? "").trim()
    );
  }
  async function audit(
    c: PoolClient,
    actor: string,
    id: string,
    action: string,
    type = "claim",
    reason: string | null = null,
  ) {
    await c.query(
      "INSERT INTO enab.audit_event(actor_id,action,entity_type,entity_id,correlation_id,result,reason) VALUES($1,$2,$3,$4,gen_random_uuid(),'ok',$5)",
      [actor, action, type, id, reason],
    );
  }
  async function evidence(
    c: Client,
    actor: string,
    id: string | null,
    purpose: string,
  ) {
    if (
      id &&
      !(
        await c.query(
          "SELECT id FROM enab.verification_evidence WHERE id=$1 AND owner_id=$2 AND purpose=$3",
          [id, actor, purpose],
        )
      ).rowCount
    )
      throw new BadRequestException(
        "Bằng chứng không tồn tại hoặc không thuộc tài khoản này.",
      );
  }
  @Controller("verification")
  @UseGuards(createAuthGuard(pool))
  class VerificationController {
    @Post("evidence") async upload(
      @Req() r: AuthRequest,
      @Body() raw: unknown,
    ) {
      const v = validate(evidenceSubmission, raw);
      const bytes = Buffer.from(v.base64, "base64");
      if (
        !validEvidenceContent(v.mime, bytes) ||
        bytes.toString("base64") !== v.base64
      )
        invalid(
          "evidence",
          "Chỉ nhận tệp PDF, PNG hoặc JPEG hợp lệ, tối đa 2 MB.",
        );
      return tx(r.auth.id, async (c) => {
        if (
          (
            await c.query(
              "SELECT count(*)::int AS n FROM enab.verification_evidence WHERE owner_id=$1 AND created_at>now()-interval '1 day'",
              [r.auth.id],
            )
          ).rows[0].n >= 10
        )
          throw new BadRequestException(
            "Đã đạt giới hạn tải bằng chứng trong ngày.",
          );
        if (
          Number(
            (
              await c.query(
                "SELECT coalesce(sum(octet_length(body)),0) AS bytes FROM enab.verification_evidence WHERE owner_id=$1",
                [r.auth.id],
              )
            ).rows[0].bytes,
          ) +
            bytes.length >
          52_428_800
        )
          throw new BadRequestException(
            "Đã đạt giới hạn lưu bằng chứng của tài khoản.",
          );
        return (
          await c.query(
            "INSERT INTO enab.verification_evidence(owner_id,purpose,file_name,mime_type,body) VALUES($1,$2,$3,$4,$5) RETURNING id,file_name AS name",
            [r.auth.id, v.purpose, v.name, v.mime, bytes],
          )
        ).rows[0];
      });
    }
    @Get("evidence/:id") async download(
      @Req() r: AuthRequest,
      @Param("id") input: string,
      @Res()
      response: {
        setHeader: (k: string, v: string) => void;
        send: (data: Buffer) => unknown;
      },
    ) {
      const id = validate(idSchema, input),
        row = (
          await pool.query(
            `SELECT e.* FROM enab.verification_evidence e WHERE e.id=$1 AND (
             e.owner_id=$2 OR (enab.has_permission($2,'claim.review',NULL) AND (
              (e.purpose='claim' AND EXISTS(SELECT FROM enab.claim c JOIN enab.shop s ON s.id=c.shop_id
               WHERE c.evidence_ref=e.id::text AND c.assigned_to=$2 AND c.submitted_by<>$2 AND s.owner_id<>$2
               AND c.status IN ('submitted','needs_info','appealed','approved')))
              OR (e.purpose='report' AND EXISTS(SELECT FROM enab.ticket t WHERE t.evidence_ref=e.id::text
               AND t.topic='verification' AND t.assigned_to=$2 AND t.requester_id<>$2
               AND ${reportOwnerSql} IS DISTINCT FROM $2::uuid AND t.status<>'closed')))))`,
            [id, r.auth.id],
          )
        ).rows[0];
      if (!row) throw new NotFoundException("Không tìm thấy bằng chứng.");
      const body = Buffer.isBuffer(row.body)
        ? row.body
        : row.body instanceof Uint8Array
          ? Buffer.from(row.body)
          : null;
      if (!validEvidenceContent(row.mime_type, body) || !body)
        throw new ServiceUnavailableException(
          "Bằng chứng không hợp lệ để tải xuống.",
        );
      const rawName =
        typeof row.file_name === "string"
          ? row.file_name.replace(/[\\/\r\n\u0000-\u001f]/g, "").trim()
          : "";
      const safeName = rawName || `bang-chung-${id}`;
      response.setHeader("Content-Type", row.mime_type);
      response.setHeader("Cache-Control", "no-store");
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader(
        "Content-Disposition",
        `attachment; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      );
      return response.send(body);
    }
    @Get("seller/:shopId") async seller(
      @Req() r: AuthRequest,
      @Param("shopId") input: string,
    ) {
      const id = validate(idSchema, input),
        s = await shop(pool, r.auth.id, id);
      const skus = (
        await pool.query(
          `SELECT k.id,k.code,k.variant,coalesce((SELECT title FROM enab.listing WHERE product_id=k.product_id ORDER BY version DESC LIMIT 1),k.code) AS title FROM enab.sku k WHERE k.shop_id=$1 AND k.active ORDER BY k.code,k.id`,
          [id],
        )
      ).rows;
      const claims = (
        await pool.query(
          'SELECT id,kind,sku_id AS "skuId",status,evidence_ref AS "evidenceId",public_summary AS summary,consent_at AS "consentAt",withdrawn_at AS "withdrawnAt",valid_from AS "validFrom",valid_until AS "validUntil",decision_reason AS reason,created_at AS "createdAt" FROM enab.claim WHERE shop_id=$1 ORDER BY created_at DESC,id DESC',
          [id],
        )
      ).rows;
      return {
        shop: { id, inclusiveEligible: inclusiveEligible(s) },
        skus,
        claims,
        policy: await verificationPolicy(pool),
      };
    }
    @Post("claims") async submit(@Req() r: AuthRequest, @Body() raw: unknown) {
      const v = validate(claimSubmission, raw);
      return tx(r.auth.id, async (c) => {
        const s = await shop(c, r.auth.id, v.shopId);
        if (v.kind === "inclusive" && !inclusiveEligible(s))
          invalid(
            "kind",
            "Nhãn Hòa nhập yêu cầu hồ sơ doanh nghiệp/đại diện có tên tổ chức và thông tin đăng ký hợp lệ.",
          );
        if (
          v.skuId &&
          !(
            await c.query(
              "SELECT id FROM enab.sku WHERE id=$1 AND shop_id=$2 AND active",
              [v.skuId, v.shopId],
            )
          ).rowCount
        )
          invalid("skuId", "SKU không thuộc gian hàng hoặc đã ngừng sử dụng.");
        await evidence(c, r.auth.id, v.evidenceId, "claim");
        const p = await verificationPolicy(c);
        if (!p || p.id !== v.contentId)
          throw new ConflictException(
            "Nội dung đồng thuận đã thay đổi. Vui lòng tải lại.",
          );
        const prior = (
          await c.query("SELECT * FROM enab.claim WHERE id=$1", [v.requestId])
        ).rows[0];
        if (prior) {
          if (
            prior.submitted_by === r.auth.id &&
            prior.shop_id === v.shopId &&
            prior.kind === v.kind &&
            prior.sku_id === v.skuId &&
            prior.evidence_ref === v.evidenceId &&
            prior.public_summary === v.summary &&
            !!prior.consent_at === v.publishConsent
          )
            return { id: prior.id, status: prior.status };
          throw new ConflictException("Mã yêu cầu đã được sử dụng.");
        }
        const replaced = await c.query(
          "UPDATE enab.claim SET status='revoked',decision_reason='Được thay bằng hồ sơ bổ sung '||$4::text WHERE shop_id=$1 AND kind=$2 AND sku_id IS NOT DISTINCT FROM $3::uuid AND status='needs_info' RETURNING id",
          [v.shopId, v.kind, v.skuId, v.requestId],
        );
        for (const old of replaced.rows)
          await audit(c, r.auth.id, old.id, "claim.replace");
        await c.query(
          `INSERT INTO enab.claim(id,shop_id,sku_id,kind,status,evidence_ref,public_summary,submitted_by,valid_from,consent_version,consent_at,consent_by) VALUES($1,$2,$3,$4,'submitted',$5,$6,$7,clock_timestamp(),$8,CASE WHEN $9::boolean THEN clock_timestamp() ELSE NULL END,$7)`,
          [
            v.requestId,
            v.shopId,
            v.skuId,
            v.kind,
            v.evidenceId,
            v.summary,
            r.auth.id,
            p.id + ":" + p.version,
            v.publishConsent,
          ],
        );
        await c.query(
          "INSERT INTO enab.consent(user_id,content_id,accepted,recorded_at) VALUES($1,$2,$3,clock_timestamp())",
          [r.auth.id, p.id, v.publishConsent],
        );
        await audit(c, r.auth.id, v.requestId, "claim.submit");
        return { id: v.requestId, status: "submitted" };
      });
    }
    @Patch("claims/:id/withdraw") async withdraw(
      @Req() r: AuthRequest,
      @Param("id") input: string,
    ) {
      const id = validate(idSchema, input);
      return tx(r.auth.id, async (c) => {
        const row = (
          await c.query(
            "SELECT c.id,c.status,c.withdrawn_at FROM enab.claim c JOIN enab.shop s ON s.id=c.shop_id WHERE c.id=$1 AND s.owner_id=$2 FOR UPDATE OF c",
            [id, r.auth.id],
          )
        ).rows[0];
        if (!row) throw new NotFoundException("Không tìm thấy hồ sơ.");
        if (["rejected", "revoked"].includes(row.status))
          throw new ConflictException(
            "Hồ sơ đã kết thúc, không thể rút đồng thuận.",
          );
        if (row.withdrawn_at) return { id };
        if (["submitted", "needs_info", "appealed"].includes(row.status))
          await c.query(
            "UPDATE enab.claim SET status='revoked',withdrawn_at=clock_timestamp(),decision_reason='Chủ gian hàng rút đồng thuận trước khi hoàn tất xét duyệt.' WHERE id=$1",
            [id],
          );
        else
          await c.query(
            "UPDATE enab.claim SET withdrawn_at=clock_timestamp() WHERE id=$1",
            [id],
          );
        const p = await verificationPolicy(c);
        if (p)
          await c.query(
            "INSERT INTO enab.consent(user_id,content_id,accepted,recorded_at) VALUES($1,$2,false,clock_timestamp())",
            [r.auth.id, p.id],
          );
        await audit(c, r.auth.id, id, "claim.withdraw");
        return { id };
      });
    }
    @Post("claims/:id/consent") async consent(
      @Req() r: AuthRequest,
      @Param("id") input: string,
      @Body() raw: unknown,
    ) {
      const id = validate(idSchema, input),
        v = validate(consentSchema, raw);
      return tx(r.auth.id, async (c) => {
        const row = (
          await c.query(
            "SELECT c.* FROM enab.claim c JOIN enab.shop s ON s.id=c.shop_id WHERE c.id=$1 AND s.owner_id=$2 FOR UPDATE OF c",
            [id, r.auth.id],
          )
        ).rows[0];
        if (!row) throw new NotFoundException("Không tìm thấy hồ sơ.");
        if (row.withdrawn_at || ["revoked", "rejected"].includes(row.status))
          throw new ConflictException(
            "Vui lòng gửi hồ sơ mới sau khi rút đồng thuận hoặc bị thu hồi.",
          );
        const p = await verificationPolicy(c);
        if (!p || p.id !== v.contentId)
          throw new ConflictException(
            "Nội dung đồng thuận đã thay đổi. Vui lòng tải lại.",
          );
        if (
          !v.accepted &&
          ["submitted", "needs_info", "appealed"].includes(row.status)
        )
          await c.query(
            "UPDATE enab.claim SET status='revoked',consent_at=NULL,consent_by=$2,consent_version=$3,withdrawn_at=clock_timestamp(),decision_reason='Chủ gian hàng rút đồng thuận trước khi hoàn tất xét duyệt.' WHERE id=$1",
            [id, r.auth.id, p.id + ":" + p.version],
          );
        else
          await c.query(
            "UPDATE enab.claim SET consent_at=CASE WHEN $2::boolean THEN clock_timestamp() ELSE NULL END,consent_by=$3,consent_version=$4,withdrawn_at=CASE WHEN $2::boolean THEN NULL ELSE clock_timestamp() END WHERE id=$1",
            [id, v.accepted, r.auth.id, p.id + ":" + p.version],
          );
        await c.query(
          "INSERT INTO enab.consent(user_id,content_id,accepted,recorded_at) VALUES($1,$2,$3,clock_timestamp())",
          [r.auth.id, p.id, v.accepted],
        );
        await audit(c, r.auth.id, id, "claim.consent");
        return { id };
      });
    }
    @Post("reports") async report(@Req() r: AuthRequest, @Body() raw: unknown) {
      const v = validate(reportSubmission, raw);
      return tx(r.auth.id, async (c) => {
        const exists =
          v.targetType === "claim"
            ? await c.query("SELECT id FROM enab.visible_claim WHERE id=$1", [
                v.targetId,
              ])
            : v.targetType === "sku"
              ? await c.query("SELECT id FROM enab.catalog WHERE id=$1", [
                  v.targetId,
                ])
              : await c.query(
                  "SELECT s.id FROM enab.shop s JOIN enab.application a ON a.id=s.application_id JOIN enab.account u ON u.id=s.owner_id WHERE s.id=$1 AND s.status='active' AND a.status='approved' AND u.status='active'",
                  [v.targetId],
                );
        if (!exists.rowCount)
          invalid(
            "targetId",
            "Đối tượng không tồn tại hoặc không còn được công khai.",
          );
        await evidence(c, r.auth.id, v.evidenceId, "report");
        const prior = (
          await c.query("SELECT * FROM enab.ticket WHERE id=$1", [v.requestId])
        ).rows[0];
        if (prior) {
          if (
            prior.requester_id === r.auth.id &&
            prior.target_id === v.targetId &&
            prior.target_type === v.targetType &&
            prior.detail === v.reason &&
            prior.evidence_ref === v.evidenceId
          )
            return { id: prior.id, status: prior.status };
          throw new ConflictException("Mã yêu cầu đã được sử dụng.");
        }
        if (
          (
            await c.query(
              "SELECT count(*)::int AS n FROM enab.ticket WHERE requester_id=$1 AND topic='verification' AND created_at>now()-interval '1 day'",
              [r.auth.id],
            )
          ).rows[0].n >= 10
        )
          throw new BadRequestException("Đã đạt giới hạn báo cáo trong ngày.");
        await c.query(
          "INSERT INTO enab.ticket(id,requester_id,topic,detail,target_type,target_id,claim_id,evidence_ref,status) VALUES($1,$2,'verification',$3,$4,$5,$6,$7,'open')",
          [
            v.requestId,
            r.auth.id,
            v.reason,
            v.targetType,
            v.targetId,
            v.targetType === "claim" ? v.targetId : null,
            v.evidenceId,
          ],
        );
        await audit(c, r.auth.id, v.requestId, "verification.report", "ticket");
        return { id: v.requestId, status: "open" };
      });
    }
    @Get("reports") async reports(@Req() r: AuthRequest) {
      return (
        await pool.query(
          'SELECT id,status,target_type AS "targetType",target_id AS "targetId",detail AS reason,resolution,created_at AS "createdAt" FROM enab.ticket WHERE requester_id=$1 AND topic=\'verification\' ORDER BY created_at DESC',
          [r.auth.id],
        )
      ).rows;
    }
    @Get("review") async queue(@Req() r: AuthRequest) {
      const canReview = await permission(pool, r.auth.id),
        canAssign = await permission(pool, r.auth.id, "claim.assign");
      if (!canReview && !canAssign)
        throw new ForbiddenException("Bạn không có quyền truy cập xác minh.");
      const claims = (
        await pool.query(
          `SELECT c.id,c.shop_id AS "shopId",s.name AS "shopName",c.kind,c.sku_id AS "skuId",k.code AS "skuCode",c.status,c.public_summary AS summary,c.evidence_ref AS "evidenceId",c.valid_until AS "validUntil",c.consent_at AS "consentAt",c.withdrawn_at AS "withdrawnAt",c.submitted_by AS "submittedBy",s.owner_id AS "ownerId" FROM enab.claim c JOIN enab.shop s ON s.id=c.shop_id LEFT JOIN enab.sku k ON k.id=c.sku_id WHERE $2::boolean AND c.assigned_to=$1 AND c.submitted_by<>$1 AND s.owner_id<>$1 AND (c.status IN ('submitted','needs_info','appealed') OR (c.status='approved' AND c.withdrawn_at IS NULL AND c.valid_until>clock_timestamp())) ORDER BY (CASE WHEN c.status='approved' THEN 1 ELSE 0 END),c.created_at LIMIT 200`,
          [r.auth.id, canReview],
        )
      ).rows;
      const reports = (
        await pool.query(
          `SELECT t.id,t.status,t.target_type AS "targetType",t.target_id AS "targetId",t.detail AS reason,t.evidence_ref AS "evidenceId" FROM enab.ticket t WHERE $2::boolean AND t.assigned_to=$1 AND t.requester_id<>$1 AND ${reportOwnerSql} IS DISTINCT FROM $1::uuid AND t.topic='verification' AND t.status<>'closed' ORDER BY t.created_at LIMIT 200`,
          [r.auth.id, canReview],
        )
      ).rows;
      const assignments = canAssign
        ? (
            await pool.query(`
        SELECT id,type,kind,status,"assigneeId","createdAt" FROM (
          SELECT id,'claim' AS type,kind,status,assigned_to AS "assigneeId",created_at AS "createdAt",
            CASE WHEN status='approved' THEN 1 ELSE 0 END AS priority
          FROM enab.claim
          WHERE status IN ('submitted','needs_info','appealed')
            OR (status='approved' AND withdrawn_at IS NULL AND valid_until>clock_timestamp())
          UNION ALL
          SELECT id,'report' AS type,NULL AS kind,status,assigned_to,created_at,0 AS priority
          FROM enab.ticket WHERE topic='verification' AND status<>'closed'
        ) tasks
        ORDER BY priority,"createdAt",id LIMIT 200`)
          ).rows
        : [];
      const officers = canAssign
        ? (
            await pool.query(`SELECT id,display_name AS name FROM enab.account
        WHERE status='active' AND enab.has_permission(id,'claim.review',NULL) ORDER BY display_name,id`)
          ).rows
        : [];
      return {
        claims,
        reports,
        actorId: r.auth.id,
        canAssign,
        assignments,
        officers,
      };
    }
    @Patch("tasks/:type/:id/assignment") async assign(
      @Req() r: AuthRequest,
      @Param("type") inputType: string,
      @Param("id") inputId: string,
      @Body() raw: unknown,
    ) {
      const type = validate(verificationTaskType, inputType),
        id = validate(idSchema, inputId),
        v = validate(taskAssignment, raw);
      return tx(r.auth.id, async (c) => {
        if (!(await permission(c, r.auth.id, "claim.assign")))
          throw new ForbiddenException(
            "Bạn không có quyền phân công xác minh.",
          );
        const row = (
          await c.query(
            type === "claim"
              ? `SELECT c.assigned_to,c.status,c.submitted_by AS requester,s.owner_id FROM enab.claim c JOIN enab.shop s ON s.id=c.shop_id WHERE c.id=$1 FOR UPDATE OF c`
              : `SELECT t.assigned_to,t.status,t.requester_id AS requester,${reportOwnerSql} AS owner_id FROM enab.ticket t WHERE t.id=$1 AND t.topic='verification' FOR UPDATE OF t`,
            [id],
          )
        ).rows[0];
        if (!row)
          throw new NotFoundException("Không tìm thấy nhiệm vụ xác minh.");
        if (
          type === "claim"
            ? !["submitted", "needs_info", "appealed", "approved"].includes(
                row.status,
              )
            : row.status === "closed"
        )
          throw new ConflictException(
            "Nhiệm vụ đã kết thúc, không thể phân công.",
          );
        if (row.assigned_to !== v.expectedAssigneeId)
          throw new ConflictException(
            "Phân công đã thay đổi. Vui lòng tải lại.",
          );
        if (v.assigneeId) {
          if (v.assigneeId === row.requester || v.assigneeId === row.owner_id)
            invalid(
              "assigneeId",
              "Cần người xử lý độc lập với chủ hồ sơ và đối tượng báo cáo.",
            );
          if (
            !(
              await c.query(
                "SELECT id FROM enab.account WHERE id=$1 AND status='active' AND enab.has_permission(id,'claim.review',NULL) FOR SHARE",
                [v.assigneeId],
              )
            ).rowCount
          )
            invalid(
              "assigneeId",
              "Người được giao phải đang hoạt động và có quyền xét duyệt.",
            );
        }
        // Table names are selected exclusively from the validated enum above.
        await c.query(
          `UPDATE enab.${type === "claim" ? "claim" : "ticket"} SET assigned_to=$2 WHERE id=$1`,
          [id, v.assigneeId],
        );
        await audit(
          c,
          r.auth.id,
          id,
          "verification.assign",
          type === "claim" ? "claim" : "ticket",
          JSON.stringify({
            from: row.assigned_to,
            to: v.assigneeId,
            reason: v.reason,
          }),
        );
        return { id, assigneeId: v.assigneeId };
      });
    }
    @Patch("claims/:id/review") async review(
      @Req() r: AuthRequest,
      @Param("id") input: string,
      @Body() raw: unknown,
    ) {
      const id = validate(idSchema, input),
        v = validate(claimReview, raw);
      return tx(r.auth.id, async (c) => {
        await reviewer(c, r.auth.id);
        const row = (
          await c.query(
            "SELECT c.*,s.owner_id FROM enab.claim c JOIN enab.shop s ON s.id=c.shop_id WHERE c.id=$1 FOR UPDATE OF c",
            [id],
          )
        ).rows[0];
        if (!row) throw new NotFoundException("Không tìm thấy hồ sơ.");
        if (row.assigned_to !== r.auth.id)
          throw new ForbiddenException("Hồ sơ chưa được phân công cho bạn.");
        if (row.owner_id === r.auth.id || row.submitted_by === r.auth.id)
          throw new ForbiddenException(
            "Không được tự xét duyệt hồ sơ của mình.",
          );
        if (row.status === "approved" && v.decision !== "revoked")
          throw new ConflictException(
            "Hồ sơ đã duyệt chỉ được thu hồi. Thay nội dung cần hồ sơ mới.",
          );
        if (
          !["submitted", "needs_info", "appealed", "approved"].includes(
            row.status,
          )
        )
          throw new ConflictException(
            "Hồ sơ không còn trong trạng thái được xử lý.",
          );
        if (v.decision === "revoked" && row.status !== "approved")
          throw new ConflictException("Chỉ thu hồi hồ sơ đã duyệt.");
        if (v.decision === "approved") {
          if (row.withdrawn_at)
            throw new ConflictException(
              "Hồ sơ đã bị rút đồng thuận, không thể phê duyệt.",
            );
          const s = await shop(c, row.owner_id, row.shop_id);
          if (row.kind === "inclusive" && !inclusiveEligible(s))
            throw new BadRequestException(
              "Hồ sơ doanh nghiệp không đáp ứng điều kiện Hòa nhập.",
            );
          const validFuture = v.validUntil
            ? !!(
                await c.query<{ ok: boolean }>(
                  "SELECT $1::timestamptz > clock_timestamp() AS ok",
                  [v.validUntil],
                )
              ).rows[0]?.ok
            : false;
          if (!v.validUntil || !validFuture)
            throw new BadRequestException({
              message: "Chọn thời hạn xác minh trong tương lai.",
              fields: [
                {
                  field: "validUntil",
                  message: "Chọn thời hạn xác minh trong tương lai.",
                },
              ],
            });
          if (
            row.sku_id &&
            !(
              await c.query(
                "SELECT id FROM enab.sku WHERE id=$1 AND shop_id=$2 AND active",
                [row.sku_id, row.shop_id],
              )
            ).rowCount
          )
            throw new BadRequestException("SKU không còn hợp lệ.");
        }
        if (v.decision === "approved") {
          const replaced = await c.query(
            "UPDATE enab.claim SET status='revoked',decision_reason='Được thay bằng hồ sơ được duyệt '||$4::text WHERE shop_id=$1 AND kind=$2 AND sku_id IS NOT DISTINCT FROM $3::uuid AND status='approved' AND id<>$4 RETURNING id",
            [row.shop_id, row.kind, row.sku_id, id],
          );
          for (const old of replaced.rows)
            await audit(c, r.auth.id, old.id, "claim.supersede");
        }
        await c.query(
          `UPDATE enab.claim SET consent_at=CASE WHEN $6::text IS NOT NULL AND public_summary IS DISTINCT FROM $6::text THEN NULL ELSE consent_at END,status=$2,reviewed_by=$3,reviewed_at=clock_timestamp(),decision_reason=$4,valid_from=CASE WHEN $2='approved' THEN clock_timestamp() ELSE valid_from END,valid_until=CASE WHEN $2='approved' THEN $5::timestamptz ELSE valid_until END,public_summary=coalesce($6,public_summary) WHERE id=$1`,
          [
            id,
            v.decision,
            r.auth.id,
            v.reason,
            v.validUntil ?? null,
            v.summary ?? null,
          ],
        );
        await audit(c, r.auth.id, id, "claim." + v.decision, "claim", v.reason);
        return { id, status: v.decision };
      });
    }
    @Patch("reports/:id/review") async reviewReport(
      @Req() r: AuthRequest,
      @Param("id") input: string,
      @Body() raw: unknown,
    ) {
      const id = validate(idSchema, input),
        v = validate(reportReview, raw);
      return tx(r.auth.id, async (c) => {
        await reviewer(c, r.auth.id);
        const row = (
          await c.query(
            `SELECT t.*,${reportOwnerSql} AS owner_id FROM enab.ticket t WHERE t.id=$1 AND t.topic='verification' FOR UPDATE OF t`,
            [id],
          )
        ).rows[0];
        if (
          !row ||
          row.assigned_to !== r.auth.id ||
          row.requester_id === r.auth.id ||
          row.owner_id === r.auth.id
        )
          throw new ForbiddenException(
            "Báo cáo chưa được phân công cho bạn hoặc có xung đột lợi ích.",
          );
        if (
          !(
            await c.query(
              "UPDATE enab.ticket SET status=$2,resolution=$3,resolved_at=CASE WHEN $2='closed' THEN clock_timestamp() ELSE NULL END WHERE id=$1 AND topic='verification' AND status<>'closed' RETURNING id",
              [id, v.status, v.resolution],
            )
          ).rowCount
        )
          throw new ConflictException("Báo cáo không tồn tại hoặc đã đóng.");
        await audit(
          c,
          r.auth.id,
          id,
          "verification.report." + v.status,
          "ticket",
          v.resolution,
        );
        return { id };
      });
    }
  }
  return VerificationController;
}
