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
  revision,
  workspaceDecision,
} from "@enab/shared/workspace";
import { validate } from "../account";
import { WorkspaceContext, type Client } from "./context";
import { WorkspaceFiles, applicationBinding, dateOnly } from "./files";
const view = (r: Record<string, any>) => ({
  id: r.id,
  seller_id: r.applicant_id,
  seller_type: r.subject_type,
  status: r.status === "submitted" ? "pending" : r.status,
  revision: r.revision,
  priority_status: r.priority_status,
  priority_reason: r.priority_reason,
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
  async accessible(c: Client, actor: string, id: unknown, write = false) {
    const row = (
      await c.query(`SELECT * FROM enab.application WHERE id=$1 FOR UPDATE`, [
        this.ctx.id(id),
      ])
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
  async check(c: Client, r: Record<string, any>) {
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
  list(actor: string) {
    return this.ctx.tx(actor, async (c) => {
      const review = await this.ctx.permission(c, actor, "application.review");
      return (
        await c.query(
          "SELECT * FROM enab.application WHERE applicant_id=$1 OR ($2 AND status<>'draft' AND applicant_id<>$1) ORDER BY updated_at DESC,id LIMIT 100",
          [actor, review],
        )
      ).rows.map(view);
    });
  }
  create(actor: string, raw: unknown) {
    const d = validate(applicationFields.extend({ requestKey: z.uuid() }), raw);
    return this.ctx.tx(actor, async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        actor + ":application:" + d.requestKey,
      ]);
      const old = (
        await c.query(
          "SELECT * FROM enab.application WHERE applicant_id=$1 AND request_key=$2",
          [actor, d.requestKey],
        )
      ).rows[0];
      if (old) {
        if (
          !isDeepStrictEqual(
            old.details,
            (({ requestKey, ...data }) => data)(d),
          )
        )
          throw new ConflictException(
            "Mã tạo hồ sơ đã dùng cho thông tin khác.",
          );
        return view(old);
      }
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
    const d = validate(applicationFields.extend({ revision }), raw);
    return this.ctx.tx(actor, async (c) => {
      const old = await this.accessible(c, actor, id, true);
      await this.canEdit(old, d.revision);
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
      const row = await this.accessible(c, actor, id, true);
      await this.canEdit(row, d.revision);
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
      const row = await this.accessible(c, actor, id, true);
      if (row.revision !== d.revision || row.status !== "rejected")
        throw new ConflictException(
          "Chỉ kháng nghị bản đã bị từ chối và chưa chỉnh sửa.",
        );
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
        if (d.action === "approved") await this.check(c, row);
        await c.query(
          "UPDATE enab.application SET status=$2,reason=$3,reviewed_by=$4,reviewed_at=clock_timestamp(),revision=revision+1 WHERE id=$1",
          [row.id, d.action, d.reason, actor],
        );
        if (
          d.action === "approved" &&
          !(
            await c.query("SELECT id FROM enab.shop WHERE application_id=$1", [
              row.id,
            ])
          ).rowCount
        )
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
