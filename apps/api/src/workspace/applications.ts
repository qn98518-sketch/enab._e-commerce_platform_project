// Registration and evidence binding ported from vu-lam seller/registration.ts.
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { requirePolicyReceipts } from "./policy-checkout";
import { z } from "zod";
import { isDeepStrictEqual } from "node:util";
import {
  applicationFields,
  applicationReady,
  normalizeApplication,
  applicationSubjectKey,
  revision,
  workspaceDecision,
} from "@enab/shared/workspace";
import { validate } from "../account";
import { WorkspaceContext, type Client } from "./context";
import { WorkspaceFiles, applicationBinding, dateOnly } from "./files";
const view = (r: Record<string, any>) => ({
  id: r.id,
  code: r.code,
  created_at:
    r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  updated_at:
    r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
  seller_id: r.applicant_id,
  seller_type: r.subject_type,
  status: r.status === "submitted" ? "pending" : r.status,
  revision: r.revision,
  priority_status: r.priority_status,
  priority_reason: r.priority_reason,
  shop_id: r.shop_id ?? null,
  details: {
    ...r.details,
    name: r.legal_name,
    registration: r.registration_ref ?? "",
    expires: dateOnly(r.authority_until),
  },
  decision_reason: r.reason,
});
export class WorkspaceApplications {
  private files: WorkspaceFiles;
  constructor(private ctx: WorkspaceContext) {
    this.files = new WorkspaceFiles(ctx);
  }
  private async admissionLock(c: Client, key: string) {
    try {
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        key,
      ]);
    } catch (e) {
      if ((e as { code?: string }).code === "55P03")
        throw new ConflictException(
          "Hồ sơ đang được xử lý ở phiên khác. Giữ nội dung và thử lại để mở đúng hồ sơ hiện có.",
        );
      throw e;
    }
  }
  private async lockApplicant(c: Client, actor: string) {
    await this.admissionLock(c, "seller-admission:" + actor);
  }
  private async duplicate(
    c: Client,
    actor: string,
    fields: ReturnType<typeof applicationFields.parse>,
    exclude?: string,
  ) {
    const owner = (
      await c.query("SELECT email FROM enab.account WHERE id=$1", [actor])
    ).rows[0];
    const key = applicationSubjectKey(fields, String(owner?.email ?? ""));
    await this.admissionLock(c, "seller-subject:" + key);
    const row = (
      await c.query(
        `SELECT a.*,a.id=$3::uuid AS is_current,
      (SELECT s.id FROM enab.shop s WHERE s.application_id=a.id ORDER BY CASE WHEN s.status='active' THEN 0 ELSE 1 END,s.id LIMIT 1) AS shop_id
      FROM enab.application a JOIN enab.account owner ON owner.id=a.applicant_id
      WHERE a.retired_at IS NULL AND (a.applicant_id=$1 OR (a.status IN ('approved','submitted','appealed') AND $4)) AND
      CASE WHEN a.subject_type='individual' THEN 'person:'||lower(owner.email)
        WHEN a.subject_type='organization' OR (a.subject_type='representative' AND a.details->>'representedType'='organization')
          THEN 'organization:'||upper(regexp_replace(coalesce(a.registration_ref,''),'[^A-Za-z0-9]','','g'))
        ELSE 'person:'||lower(coalesce(a.details->>'representedEmail','')) END=$2
      ORDER BY CASE WHEN a.status='approved' AND EXISTS(SELECT 1 FROM enab.shop s WHERE s.application_id=a.id AND s.status='active') THEN 0 WHEN a.status='approved' THEN 1 WHEN a.status IN ('submitted','appealed') THEN 2 WHEN a.status='needs_info' THEN 3 WHEN a.status='draft' THEN 4 ELSE 5 END,(a.applicant_id=$1) DESC,a.created_at,a.id LIMIT 1`,
        [actor, key, exclude ?? null, !!key.split(":")[1]],
      )
    ).rows[0];
    if (row && row.applicant_id !== actor)
      throw new ConflictException(
        "Chủ thể này đã có hồ sơ chờ xét duyệt hoặc đã được duyệt. Vui lòng theo dõi hồ sơ đã gửi hoặc liên hệ hỗ trợ; không tạo hồ sơ thay thế.",
      );
    // A canonical existing draft can continue even if older code left other
    // duplicate drafts behind. Never delete history or let the chosen row block itself.
    return row?.id === exclude ? undefined : row;
  }
  private duplicateError(row: Record<string, any>) {
    return new ConflictException({
      message:
        "Tài khoản đã có hồ sơ bán hàng. Hãy tiếp tục hồ sơ hiện tại. Chỉ có thể đăng ký mới sau khi xóa gian hàng đủ điều kiện.",
      code: "APPLICATION_EXISTS",
      applicationId: row.id,
    });
  }
  async accessible(c: Client, actor: string, id: unknown, write = false) {
    const row = (
      await c.query(
        `SELECT * FROM enab.application WHERE id=$1 AND retired_at IS NULL FOR UPDATE`,
        [this.ctx.id(id)],
      )
    ).rows[0];
    if (
      !row ||
      !(
        row.applicant_id === actor ||
        (!write &&
          row.status !== "draft" &&
          (await this.ctx.permission(c, actor, "application.review")))
      )
    )
      throw new NotFoundException("Không tìm thấy hồ sơ được phép xem.");
    return row;
  }
  async canEdit(row: Record<string, any>, expected: number) {
    if (
      row.revision !== expected ||
      !["draft", "needs_info", "rejected"].includes(row.status)
    )
      throw new ConflictException(
        "Hồ sơ đã đổi phiên bản hoặc không còn được chỉnh sửa.",
      );
  }
  private async checkSingle(c: Client, row: Record<string, any>) {
    if (
      (
        await c.query(
          "SELECT 1 FROM enab.application WHERE applicant_id=$1 AND id<>$2 AND retired_at IS NULL AND (status NOT IN ('draft','rejected') OR (created_at,id) < ($3::timestamptz,$2::uuid)) LIMIT 1",
          [row.applicant_id, row.id, row.created_at],
        )
      ).rowCount
    )
      throw new ConflictException(
        "Tài khoản đã có hồ sơ khác. Hãy liên hệ hỗ trợ để xử lý hồ sơ trùng.",
      );
  }
  async check(c: Client, r: Record<string, any>) {
    const ready = validate(applicationReady, {
      ...r.details,
      sellerType: r.subject_type,
      name: r.legal_name,
      registration: r.registration_ref ?? "",
      expires: dateOnly(r.authority_until),
    });
    const categories = (
      await c.query(
        "SELECT name FROM enab.category WHERE active=true AND name=ANY($1::text[])",
        [ready.business.categories],
      )
    ).rows;
    if (categories.length !== ready.business.categories.length)
      throw new ConflictException(
        "Ngành hàng đã thay đổi. Chọn lại ngành hàng đang hoạt động.",
      );
    const duplicate = await this.duplicate(c, r.applicant_id, ready, r.id);
    if (duplicate) throw this.duplicateError(duplicate);
    const rows = (
      await c.query(
        "SELECT id,purpose_detail FROM enab.workspace_file WHERE target_id=$1 AND purpose='application' AND owner_id=$2 AND binding=$3",
        [r.id, r.applicant_id, applicationBinding(r)],
      )
    ).rows;
    const has = (s: string) => rows.some((x) => x.purpose_detail === s);
    const d = r.details;
    if (!has("identity"))
      throw new ConflictException(
        "Cần bằng chứng danh tính/quyền bán khớp thông tin hiện tại.",
      );
    if (
      r.subject_type !== "individual" &&
      (!d.representative?.trim() ||
        d.scope !== "sell" ||
        !r.authority_until ||
        dateOnly(r.authority_until) <
          new Intl.DateTimeFormat("sv-SE", {
            timeZone: "Asia/Ho_Chi_Minh",
          }).format(new Date()) ||
        !has("authority"))
    )
      throw new ConflictException(
        "Cần đại diện có quyền bán và giấy ủy quyền còn hiệu lực.",
      );
    if (r.subject_type === "organization" && !r.registration_ref?.trim())
      throw new ConflictException("Cần mã đăng ký tổ chức.");
    if (d.priority && !has("priority"))
      throw new ConflictException(
        "Bổ sung hồ sơ ưu tiên hoặc bỏ lựa chọn ưu tiên.",
      );
    return rows.map((x) => x.id);
  }
  list(actor: string, ownOnly = false, queue?:{shopId?:string}) {
    return this.ctx.tx(actor, async (c) => {
      const review =
        !ownOnly && (await this.ctx.permission(c, actor, "application.review"));
      return (
        await c.query(
          `SELECT a.*,selected.id AS shop_id FROM enab.application a
           LEFT JOIN LATERAL (SELECT s.id FROM enab.shop s WHERE s.application_id=a.id AND ($3::uuid IS NULL OR s.id=$3)
             ORDER BY CASE WHEN s.status='active' THEN 0 ELSE 1 END,s.id LIMIT 1) selected ON true
           WHERE a.retired_at IS NULL AND ($3::uuid IS NULL OR selected.id IS NOT NULL)
           AND ((NOT $4::boolean AND a.applicant_id=$1) OR ($2 AND a.status<>'draft' AND a.applicant_id<>$1))
           ORDER BY CASE WHEN $4 AND a.status IN ('submitted','appealed') THEN 0 ELSE 1 END,a.updated_at DESC,a.id LIMIT 100`,
          [actor, review,queue?.shopId ?? null,!!queue],
        )
      ).rows.map(view);
    });
  }
  create(
    actor: string,
    raw: unknown,
  ): Promise<ReturnType<typeof view> & { resumed?: boolean }> {
    const parsed = validate(
      applicationFields.extend({ requestKey: z.uuid() }),
      raw,
    );
    const d = {
      ...normalizeApplication(parsed),
      requestKey: parsed.requestKey,
    };
    return this.ctx.tx(actor, async (c) => {
      await this.lockApplicant(c, actor);
      const old = (
        await c.query(
          "SELECT * FROM enab.application WHERE applicant_id=$1 AND request_key=$2",
          [actor, d.requestKey],
        )
      ).rows[0];
      if (old?.retired_at)
        throw new ConflictException(
          "Hồ sơ cũ đã được lưu trữ. Hãy tải lại trang để đăng ký mới.",
        );
      if (old) {
        if (
          !isDeepStrictEqual(
            normalizeApplication(applicationFields.parse(old.details)),
            (({ requestKey, ...data }) => data)(d),
          )
        )
          throw new ConflictException(
            "Mã tạo hồ sơ đã dùng cho thông tin khác.",
          );
        return view(old);
      }
      const existing = (
        await c.query(
          "SELECT * FROM enab.application WHERE applicant_id=$1 AND retired_at IS NULL ORDER BY (status='approved') DESC, (status IN ('submitted','appealed')) DESC, created_at,id LIMIT 1",
          [actor],
        )
      ).rows[0];
      if (existing) {
        if (
          existing.status === "draft" &&
          existing.subject_type === d.sellerType
        )
          return { ...view(existing), resumed: true };
        throw this.duplicateError(existing);
      }
      const duplicate = await this.duplicate(c, actor, d);
      if (duplicate) return { ...view(duplicate), resumed: true };
      const { requestKey, ...details } = d;
      const row = (
        await c.query(
          "INSERT INTO enab.application(applicant_id,subject_type,legal_name,status,details,registration_ref,organization_name,authority_basis,authority_until,request_key) VALUES($1,$2,$3,'draft',$4,$5,$6,$7,$8,$9) RETURNING *",
          [
            actor,
            d.sellerType,
            d.name,
            JSON.stringify(details),
            d.registration || null,
            d.sellerType === "organization" ? d.name : null,
            d.scope === "sell" ? "Giấy ủy quyền bán hàng" : null,
            d.expires || null,
            requestKey,
          ],
        )
      ).rows[0];
      await this.ctx.audit(
        c,
        actor,
        "application",
        row.id,
        "workspace.application.draft",
        { revision: row.revision },
      );
      return view(row);
    });
  }
  update(actor: string, id: unknown, raw: unknown) {
    const parsed = validate(applicationFields.extend({ revision }), raw);
    const d = { ...normalizeApplication(parsed), revision: parsed.revision };
    return this.ctx.tx(actor, async (c) => {
      await this.lockApplicant(c, actor);
      const old = await this.accessible(c, actor, id, true);
      await this.canEdit(old, d.revision);
      if (old.subject_type !== d.sellerType)
        throw new ConflictException(
          "Không thể đổi vai trò đã đăng ký của hồ sơ bán hàng.",
        );
      const duplicate = await this.duplicate(c, actor, d, old.id);
      if (duplicate) throw this.duplicateError(duplicate);
      const { revision: rev, ...details } = d;
      const row = (
        await c.query(
          "UPDATE enab.application SET subject_type=$2,legal_name=$3,details=$4,registration_ref=$5,organization_name=$6,authority_basis=$7,authority_until=$8,revision=revision+1,status=CASE WHEN status='rejected' THEN 'draft' ELSE status END,priority_status=NULL,priority_reason=NULL WHERE id=$1 RETURNING *",
          [
            old.id,
            d.sellerType,
            d.name,
            JSON.stringify(details),
            d.registration || null,
            d.sellerType === "organization" ? d.name : null,
            d.scope === "sell" ? "Giấy ủy quyền bán hàng" : null,
            d.expires || null,
          ],
        )
      ).rows[0];
      await this.ctx.audit(
        c,
        actor,
        "application",
        old.id,
        "workspace.application.edit",
        {
          previousRevision: old.revision,
          revision: row.revision,
          previous: view(old),
        },
      );
      return view(row);
    });
  }
  submit(actor: string, id: unknown, raw: unknown) {
    const d = validate(z.object({ revision }).strict(), raw);
    return this.ctx.tx(actor, async (c) => {
      await this.lockApplicant(c, actor);
      const row = await this.accessible(c, actor, id, true);
      await this.canEdit(row, d.revision);
      await this.checkSingle(c, row);
      const evidence = await this.check(c, row);
      await requirePolicyReceipts(c, actor);
      await c.query(
        "UPDATE enab.application SET status='submitted',revision=revision+1,submitted_at=clock_timestamp(),priority_status=CASE WHEN (details->>'priority')::boolean THEN 'pending' ELSE NULL END WHERE id=$1",
        [row.id],
      );
      await this.ctx.audit(
        c,
        actor,
        "application",
        row.id,
        "workspace.application.submit",
        { revision: row.revision + 1, evidenceIds: evidence },
      );
      return { ok: true };
    });
  }
  appeal(actor: string, id: unknown, raw: unknown) {
    const d = validate(
      z
        .object({ revision, reason: z.string().trim().min(3).max(2000) })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      await this.lockApplicant(c, actor);
      const row = await this.accessible(c, actor, id, true);
      if (row.revision !== d.revision || row.status !== "rejected")
        throw new ConflictException(
          "Chỉ kháng nghị bản đã bị từ chối và chưa chỉnh sửa.",
        );
      await this.checkSingle(c, row);
      const fields = validate(applicationFields, {
        ...row.details,
        sellerType: row.subject_type,
        name: row.legal_name,
        registration: row.registration_ref ?? "",
        expires: dateOnly(row.authority_until),
      });
      const duplicate = await this.duplicate(c, actor, fields, row.id);
      if (duplicate) throw this.duplicateError(duplicate);
      await c.query(
        "UPDATE enab.application SET status='appealed',revision=revision+1 WHERE id=$1",
        [row.id],
      );
      await this.ctx.audit(
        c,
        actor,
        "application",
        row.id,
        "workspace.application.appeal",
        {
          revision: row.revision + 1,
          reason: d.reason,
          originalDecision: row.reason,
        },
      );
      return { ok: true };
    });
  }
  decide(actor: string, id: unknown, raw: unknown, priority = false) {
    const d = validate(workspaceDecision, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "application.review");
      const row = await this.accessible(c, actor, id);
      if (row.applicant_id === actor)
        throw new ForbiddenException("Không tự duyệt hồ sơ của mình.");
      if (
        row.revision !== d.revision ||
        !["submitted", "appealed", ...(priority ? ["approved"] : [])].includes(
          row.status,
        )
      )
        throw new ConflictException("Hồ sơ đã thay đổi hoặc chưa gửi duyệt.");
      if (priority) {
        if (
          row.priority_status !== "pending" ||
          !["approved", "rejected"].includes(d.action)
        )
          throw new ConflictException("Ưu tiên không chờ quyết định.");
        await c.query(
          "UPDATE enab.application SET priority_status=$2,priority_reason=$3,revision=revision+1 WHERE id=$1",
          [row.id, d.action, d.reason],
        );
      } else {
        if (d.action === "approved") {
          await this.lockApplicant(c, row.applicant_id);
          await this.checkSingle(c, row);
          await this.check(c, row);
        }
        await c.query(
          "UPDATE enab.application SET status=$2,reason=$3,reviewed_by=$4,reviewed_at=clock_timestamp(),revision=revision+1 WHERE id=$1",
          [row.id, d.action, d.reason, actor],
        );
        if (d.action === "approved") {
          const existing = (
            await c.query(
              "SELECT id,status FROM enab.shop WHERE application_id=$1 AND owner_id=$2 FOR UPDATE",
              [row.id, row.applicant_id],
            )
          ).rows[0];
          if (existing) {
            if (existing.status !== "pending")
              throw new ConflictException(
                "Gian hàng không ở trạng thái chờ xác minh.",
              );
            await c.query(
              "UPDATE enab.shop SET status='active',published_at=clock_timestamp(),workspace_revision=workspace_revision+1 WHERE id=$1",
              [existing.id],
            );
            await this.ctx.audit(
              c,
              actor,
              "shop",
              existing.id,
              "workspace.shop.reverified",
              { applicationId: row.id },
              existing.id,
            );
          } else {
            await c.query(
              "INSERT INTO enab.shop(owner_id,application_id,name,description,status,published_at) VALUES($1,$2,$3,$4,'active',clock_timestamp())",
              [
                row.applicant_id,
                row.id,
                row.legal_name,
                row.details.description ?? "",
              ],
            );
          }
        }
      }
      await this.ctx.audit(
        c,
        actor,
        "application",
        row.id,
        priority
          ? "workspace.application.priority"
          : "workspace.application.decision",
        { action: d.action, reason: d.reason, revision: row.revision + 1 },
      );
      await this.ctx.notify(
        c,
        row.applicant_id,
        "workspace-application:" + row.id + ":" + (row.revision + 1),
        {
          kind: "workspace",
          title: "Hồ sơ bán hàng có kết quả mới",
          body: d.reason || d.action,
          applicationId: row.id,
        },
      );
      return { ok: true };
    });
  }
  history(actor: string, id: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const row = await this.accessible(c, actor, id);
      return this.ctx.events(c, "application", row.id);
    });
  }
  evidence(actor: string, id: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const a = await this.accessible(c, actor, id);
      return (
        await c.query(
          "SELECT id,file_name AS filename,purpose_detail AS purpose,binding FROM enab.workspace_file WHERE target_id=$1 AND purpose='application' ORDER BY created_at,id",
          [a.id],
        )
      ).rows.map((f) => ({
        id: f.id,
        filename: f.filename,
        purpose: f.purpose,
        current: f.binding === applicationBinding(a),
      }));
    });
  }
  upload(actor: string, id: unknown, raw: unknown) {
    const d = validate(
      z
        .object({
          revision,
          purpose: z.enum(["identity", "authority", "priority"]),
          filename: z.string().min(1).max(200),
          content: z.string().max(2800000),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const row = await this.accessible(c, actor, id, true);
      await this.canEdit(row, d.revision);
      if (
        (d.purpose === "authority" && row.subject_type === "individual") ||
        (d.purpose === "priority" &&
          (row.subject_type !== "organization" || !row.details.priority))
      )
        throw new ConflictException(
          "Loại tài liệu không phù hợp với chủ thể hoặc đề nghị hiện tại.",
        );
      const file = await this.files.insert(
        c,
        actor,
        "application",
        row.id,
        { filename: d.filename, content: d.content },
        applicationBinding(row),
      );
      await c.query(
        "UPDATE enab.workspace_file SET purpose_detail=$2 WHERE id=$1",
        [file.id, d.purpose],
      );
      return file;
    });
  }
}
