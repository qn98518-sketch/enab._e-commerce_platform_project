import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { z } from "zod";
import type { PoolClient } from "pg";
import {
  cmsEntry,
  cmsAction,
  cmsConsent,
  cmsKinds,
  cmsChannels,
  cmsData,
  type CmsRecord,
} from "@enab/shared/cms";
import { adminQuery } from "@enab/shared/admin";
import { validate } from "../account";
import { WorkspaceContext } from "../workspace/context";
import { portalCommand } from "../admin/command";
const read = "admin.cms.read",
  manage = "admin.cms.manage";
const dto = (r: Record<string, any>) => ({
  id: r.id,
  kind: r.kind,
  slug: r.slug,
  version: r.version,
  title: r.title,
  body: r.body,
  channel: r.cms_channel,
  data: r.cms_data,
  publishedAt: r.published_at,
  endsAt: r.ends_at,
  status: r.cms_stage,
  revision: r.cms_revision,
  dataRevision: r.cms_data_revision,
  subjectId: r.cms_subject_id,
  createdBy: r.created_by,
  updatedBy: r.cms_updated_by,
  submittedBy: r.cms_submitted_by,
  reviewedBy: r.reviewed_by,
  updatedAt: r.updated_at,
});
export class CmsService {
  constructor(readonly ctx: WorkspaceContext) {}
  async publicList(raw: unknown) {
    const q = validate(
      z
        .object({
          channel: z.enum(cmsChannels).default("marketplace"),
          kind: z.enum(cmsKinds).optional(),
        })
        .strict(),
      raw,
    );
    try {
      const r = await this.ctx.pool.query(
        `WITH latest AS(SELECT DISTINCT ON(kind,slug) * FROM enab.content WHERE cms_channel=$1 AND ($2='' OR kind=$2) AND cms_stage IN('published','hidden') AND published_at<=clock_timestamp() ORDER BY kind,slug,version DESC), visible AS(SELECT c.id,c.kind,c.slug,c.version,c.title,c.body,c.cms_channel AS channel,c.cms_data AS data,c.published_at AS "publishedAt",c.ends_at AS "endsAt" FROM latest c WHERE c.cms_stage='published' AND (c.ends_at IS NULL OR c.ends_at>clock_timestamp()) AND (c.kind<>'story' OR enab.cms_consent_active(c.id,c.cms_data_revision,clock_timestamp())) ORDER BY (c.cms_data->>'position')::int,c.id LIMIT 100) SELECT coalesce((SELECT jsonb_agg(v) FROM visible v),'[]'::jsonb) AS items,coalesce((SELECT jsonb_agg(DISTINCT kind) FROM enab.content WHERE cms_channel=$1 AND cms_stage IN('published','hidden') AND published_at<=clock_timestamp()),'[]'::jsonb) AS "managedKinds",clock_timestamp() AS at`,
        [q.channel, q.kind ?? ""],
      );
      return r.rows[0];
    } catch {
      throw new ServiceUnavailableException(
        "Nội dung đang được cập nhật. Vui lòng thử lại sau.",
      );
    }
  }
  private async row(c: PoolClient, id: string, lock = false) {
    const r = (
      await c.query(
        `SELECT * FROM enab.content WHERE id=$1 AND cms_stage IS NOT NULL ${lock ? "FOR UPDATE" : "FOR SHARE"}`,
        [this.ctx.id(id)],
      )
    ).rows[0];
    if (!r)
      throw new NotFoundException("Không có phiên bản nội dung được quản lý.");
    return r;
  }
  list(actor: string, raw: unknown) {
    const q = validate(
      adminQuery
        .extend({
          kind: z.enum(cmsKinds).optional(),
          channel: z.enum(cmsChannels).optional(),
          slot: cmsData.shape.slot.optional(),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, read);
      const args = [q.q, q.status, q.kind ?? "", q.channel ?? "", q.slot ?? ""];
      const where = `cms_stage IS NOT NULL AND ($1='' OR strpos(lower(title||' '||slug),lower($1))>0) AND ($2='' OR cms_stage=$2) AND ($3='' OR kind=$3) AND ($4='' OR cms_channel=$4) AND ($5='' OR cms_data->>'slot'=$5)`;
      const total = (
        await c.query(
          `SELECT count(*)::int AS total FROM enab.content WHERE ${where}`,
          args,
        )
      ).rows[0].total;
      const rows = (
        await c.query(
          `SELECT * FROM enab.content WHERE ${where} ORDER BY updated_at DESC,id LIMIT $6 OFFSET $7`,
          [...args, q.size, (q.page - 1) * q.size],
        )
      ).rows;
      return { items: rows.map(dto), total, page: q.page, size: q.size };
    });
  }
  preview(actor: string, id: string) {
    return this.ctx.tx(actor, async (c) => {
      const r = await this.row(c, id);
      if (
        r.cms_subject_id !== actor &&
        r.created_by !== actor &&
        !(await this.ctx.permission(c, actor, read))
      )
        throw new NotFoundException("Không có nội dung được phép xem.");
      const canRead = await this.ctx.permission(c, actor, read);
      const entry = dto(r);
      const publicEntry = {
        id: entry.id,
        kind: entry.kind,
        slug: entry.slug,
        version: entry.version,
        title: entry.title,
        body: entry.body,
        channel: entry.channel,
        data: entry.data,
        publishedAt: entry.publishedAt,
        endsAt: entry.endsAt,
        status: entry.status,
        revision: entry.revision,
        dataRevision: entry.dataRevision,
      };
      const consents = (
        await c.query(
          `SELECT id,purpose,version,expires_at,consented_at,withdrawn_at FROM enab.publication_consent WHERE content_id=$1 AND subject_id=$2 ORDER BY consented_at DESC,id`,
          [r.id, actor],
        )
      ).rows;
      return {
        entry: canRead ? entry : publicEntry,
        canConsent: r.cms_subject_id === actor,
        consents,
        consentActive:
          r.kind === "story"
            ? (
                await c.query(
                  "SELECT enab.cms_consent_active($1,$2,clock_timestamp()) AS ok",
                  [r.id, r.cms_data_revision],
                )
              ).rows[0].ok
            : false,
      };
    });
  }
  history(actor: string, id: string) {
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, read);
      await this.row(c, id);
      return (
        await c.query(
          `SELECT revision,snapshot,actor_id,reason,created_at FROM enab.cms_revision_snapshot WHERE content_id=$1 ORDER BY revision DESC LIMIT 100`,
          [id],
        )
      ).rows;
    });
  }
  private async references(c: PoolClient, d: z.infer<typeof cmsEntry>) {
    if (
      d.subjectId &&
      !(
        await c.query(
          `SELECT id FROM enab.account WHERE id=$1 AND status='active' AND closed_at IS NULL`,
          [d.subjectId],
        )
      ).rowCount
    )
      throw new ConflictException("Chủ thể nội dung không hoạt động.");
    if (d.data.skuIds.length) {
      const r = await c.query(
        `SELECT id FROM enab.catalog WHERE id=ANY($1::uuid[])`,
        [d.data.skuIds],
      );
      if (r.rowCount !== new Set(d.data.skuIds).size)
        throw new ConflictException("Có SKU chưa công khai hoặc đã ngừng bán.");
    }
    if (d.data.shopIds.length) {
      const r = await c.query(
        `SELECT s.id FROM enab.shop s JOIN enab.application a ON a.id=s.application_id JOIN enab.account u ON u.id=s.owner_id WHERE s.id=ANY($1::uuid[]) AND s.status='active' AND a.status='approved' AND u.status='active' AND u.closed_at IS NULL`,
        [d.data.shopIds],
      );
      if (r.rowCount !== new Set(d.data.shopIds).size)
        throw new ConflictException(
          "Có gian hàng chưa đủ điều kiện công khai.",
        );
    }
  }
  save(actor: string, raw: unknown, id?: string) {
    const d = validate(cmsEntry, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return portalCommand(
        c,
        "cms_command",
        actor,
        d.requestKey,
        { method: "save", id: id ?? null, ...d },
        async () => {
          const old = id ? await this.row(c, id, true) : null;
          if (
            old &&
            (old.cms_revision !== d.revision ||
              !["draft", "needs_info", "rejected"].includes(old.cms_stage))
          )
            throw new ConflictException(
              "Bản này đã đổi hoặc đã được duyệt/công bố. Hãy tạo phiên bản mới.",
            );
          if (
            old &&
            (old.kind !== d.kind ||
              old.slug !== d.slug ||
              old.cms_channel !== d.channel)
          )
            throw new ConflictException(
              "Không đổi định danh/kênh của một phiên bản.",
            );
          await this.references(c, d);
          let r;
          if (old) {
            r = (
              await c.query(
                `UPDATE enab.content SET title=$2,body=$3,cms_data=$4,cms_subject_id=$5,published_at=$6,ends_at=$7,cms_stage='draft',workspace_status='draft',reviewed_by=NULL,cms_updated_by=$8,cms_revision=cms_revision+1,cms_data_revision=cms_data_revision+1,updated_at=clock_timestamp() WHERE id=$1 RETURNING *`,
                [
                  old.id,
                  d.title,
                  d.body,
                  JSON.stringify(d.data),
                  d.subjectId,
                  d.publishAt,
                  d.endsAt,
                  actor,
                ],
              )
            ).rows[0];
          } else {
            await c.query(
              `SELECT pg_advisory_xact_lock(hashtextextended($1,0))`,
              ["cms:" + d.kind + ":" + d.slug],
            );
            const version = Number(
              (
                await c.query(
                  `SELECT coalesce(max(version),0)+1 AS version FROM enab.content WHERE kind=$1 AND slug=$2`,
                  [d.kind, d.slug],
                )
              ).rows[0].version,
            );
            r = (
              await c.query(
                `INSERT INTO enab.content(kind,slug,version,title,body,cms_channel,cms_data,cms_subject_id,published_at,ends_at,cms_stage,created_by,cms_updated_by,workspace_status,workspace_sample) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'draft',$11,$11,'draft',false) RETURNING *`,
                [
                  d.kind,
                  d.slug,
                  version,
                  d.title,
                  d.body,
                  d.channel,
                  JSON.stringify(d.data),
                  d.subjectId,
                  d.publishAt,
                  d.endsAt,
                  actor,
                ],
              )
            ).rows[0];
          }
          await this.snapshot(c, actor, r, "Lưu bản nháp");
          if (r.kind === "story" && r.cms_subject_id)
            await this.ctx.notify(
              c,
              r.cms_subject_id,
              "cms-consent-needed:" + r.id + ":" + r.cms_data_revision,
              {
                kind: "workspace",
                title: "Có nội dung cần bạn đọc và đồng thuận",
                body: "Bạn có thể xem nội dung, mục đích, thời hạn và tự quyết định đồng ý công bố.",
                contentId: r.id,
              },
            );
          return dto(r);
        },
      );
    });
  }
  private async snapshot(
    c: PoolClient,
    actor: string,
    r: Record<string, any>,
    reason: string,
  ) {
    await c.query(
      `INSERT INTO enab.cms_revision_snapshot(content_id,revision,snapshot,actor_id,reason) VALUES($1,$2,$3,$4,$5)`,
      [r.id, r.cms_revision, JSON.stringify(dto(r)), actor, reason],
    );
    await this.ctx.audit(c, actor, "content", r.id, "cms." + r.cms_stage, {
      revision: r.cms_revision,
      version: r.version,
      reason,
    });
  }
  action(actor: string, id: string, raw: unknown) {
    const d = validate(cmsAction, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return portalCommand(
        c,
        "cms_command",
        actor,
        d.requestKey,
        { method: "action", id, ...d },
        async () => {
          const r = await this.row(c, id, true);
          if (r.cms_revision !== d.revision)
            throw new ConflictException("Phiên bản đã thay đổi.");
          const transitions: Record<string, Record<string, string>> = {
            draft: { submit: "submitted" },
            needs_info: { submit: "submitted" },
            submitted: {
              approve: "approved",
              supplement: "needs_info",
              reject: "rejected",
            },
            approved: { publish: "published" },
            published: { hide: "hidden" },
            hidden: { publish: "published" },
          };
          const next = transitions[r.cms_stage]?.[d.action];
          if (!next)
            throw new ConflictException("Thao tác không phù hợp trạng thái.");
          if (
            ["approve", "supplement", "reject"].includes(d.action) &&
            [
              r.created_by,
              r.cms_updated_by,
              r.cms_submitted_by,
              r.cms_subject_id,
            ].includes(actor)
          )
            throw new ForbiddenException(
              "Người xét duyệt cần độc lập với người tạo/sửa/gửi và chủ thể nội dung.",
            );
          if (d.action === "publish") {
            if (!r.reviewed_by)
              throw new ConflictException("Chưa có người duyệt độc lập.");
            const at = r.published_at ?? new Date().toISOString();
            if (
              r.ends_at &&
              Date.parse(r.ends_at) <= Math.max(Date.now(), Date.parse(at))
            )
              throw new ConflictException(
                "Lịch hiển thị đã hết hoặc không hợp lệ.",
              );
            if (
              r.kind === "story" &&
              !(
                await c.query(
                  "SELECT enab.cms_consent_active($1,$2,$3::timestamptz) AS ok",
                  [r.id, r.cms_data_revision, at],
                )
              ).rows[0].ok
            )
              throw new ConflictException(
                "Chưa có đồng thuận đúng chủ thể/phiên bản còn hiệu lực khi công bố.",
              );
            await this.references(c, {
              ...r,
              subjectId: r.cms_subject_id,
              data: r.cms_data,
            } as z.infer<typeof cmsEntry>);
          }
          const result = (
            await c.query(
              `UPDATE enab.content SET cms_stage=$2,cms_revision=cms_revision+1,cms_submitted_by=CASE WHEN $3='submit' THEN $4 ELSE cms_submitted_by END,reviewed_by=CASE WHEN $3='approve' THEN $4 ELSE reviewed_by END,workspace_status=CASE WHEN $2='published' THEN 'approved' ELSE 'draft' END,published_at=CASE WHEN $2='published' THEN coalesce(published_at,clock_timestamp()) ELSE published_at END,updated_at=clock_timestamp() WHERE id=$1 RETURNING *`,
              [r.id, next, d.action, actor],
            )
          ).rows[0];
          await this.snapshot(c, actor, result, d.reason);
          if (r.created_by !== actor)
            await this.ctx.notify(
              c,
              r.created_by,
              "cms:" + r.id + ":" + result.cms_revision,
              {
                kind: "workspace",
                title: "Nội dung có cập nhật xét duyệt",
                body: d.reason,
              },
            );
          return dto(result);
        },
      );
    });
  }
  consent(actor: string, id: string, raw: unknown) {
    const d = validate(cmsConsent, raw);
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "cms_command",
        actor,
        d.requestKey,
        { method: "consent", id, ...d },
        async () => {
          const r = await this.row(c, id, true);
          if (r.cms_subject_id !== actor)
            throw new ForbiddenException(
              "Chỉ chủ thể nội dung được đồng thuận.",
            );
          if (r.cms_data_revision !== d.dataRevision)
            throw new ConflictException(
              "Nội dung đã thay đổi; đọc lại trước khi đồng thuận.",
            );
          if (Date.parse(d.expiresAt) <= Date.now())
            throw new ConflictException("Thời hạn đồng thuận không hợp lệ.");
          if (d.purpose === "story" && r.kind !== "story")
            throw new ConflictException("Mục đích không khớp loại nội dung.");
          const result = (
            await c.query(
              `INSERT INTO enab.publication_consent(content_id,subject_id,data_revision,purpose,version,expires_at,request_key) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,purpose,expires_at,consented_at`,
              [
                r.id,
                actor,
                r.cms_data_revision,
                d.purpose,
                d.version,
                d.expiresAt,
                d.requestKey,
              ],
            )
          ).rows[0];
          await this.ctx.audit(c, actor, "content", r.id, "cms.consent.give", {
            purpose: d.purpose,
            dataRevision: r.cms_data_revision,
          });
          return result;
        },
      ),
    );
  }
  withdraw(actor: string, id: string, raw: unknown) {
    const d = validate(z.object({ requestKey: z.uuid() }).strict(), raw);
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "cms_command",
        actor,
        d.requestKey,
        { method: "withdraw", id },
        async () => {
          const r = (
            await c.query(
              `SELECT * FROM enab.publication_consent WHERE id=$1 AND subject_id=$2 FOR UPDATE`,
              [this.ctx.id(id), actor],
            )
          ).rows[0];
          if (!r) throw new NotFoundException("Không có đồng thuận của bạn.");
          if (!r.withdrawn_at)
            await c.query(
              `UPDATE enab.publication_consent SET withdrawn_at=clock_timestamp() WHERE subject_id=$1 AND content_id=$2 AND data_revision=$3 AND purpose=$4 AND withdrawn_at IS NULL`,
              [actor, r.content_id, r.data_revision, r.purpose],
            );
          await this.ctx.audit(
            c,
            actor,
            "content",
            r.content_id,
            "cms.consent.withdraw",
            { consentId: r.id },
          );
          return { id: r.id, withdrawn: true };
        },
      ),
    );
  }
  subjects(actor: string, raw: unknown) {
    const q = validate(
      z.object({ q: z.string().trim().min(3).max(120) }).strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return (
        await c.query(
          `SELECT id,display_name AS name,left(email,2)||'***@'||split_part(email,'@',2) AS email FROM enab.account WHERE status='active' AND closed_at IS NULL AND (strpos(lower(email),lower($1))>0 OR strpos(lower(display_name),lower($1))>0) ORDER BY display_name,id LIMIT 12`,
          [q.q],
        )
      ).rows;
    });
  }
  consents(actor: string) {
    return this.ctx.tx(
      actor,
      async (c) =>
        (
          await c.query(
            `SELECT pc.id,pc.content_id,c.title,c.version AS content_version,pc.purpose,pc.version,pc.data_revision,pc.expires_at,pc.consented_at,pc.withdrawn_at FROM enab.publication_consent pc JOIN enab.content c ON c.id=pc.content_id WHERE pc.subject_id=$1 ORDER BY pc.consented_at DESC,pc.id LIMIT 100`,
            [actor],
          )
        ).rows,
    );
  }
}
