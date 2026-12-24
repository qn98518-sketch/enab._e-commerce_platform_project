// Versioned policies/help adapted from vu-lam. Demo legal seeds are intentionally excluded.
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import { validate } from "../account";
import { policyInput, helpInput } from "@enab/shared/workspace";
import { WorkspaceContext, type Client } from "./context";
import type { Pool } from "pg";
const keys = [
  "purchase",
  "shipping",
  "returns",
  "protection",
  "terms",
  "privacy",
  "accessibility",
];
const policyRow = (r: Record<string, any>) => ({
  ...r,
  id: r.id,
  policy_key: r.slug,
  owner: r.owner_label,
  effective_at: r.published_at ?? r.effective_at,
  status: r.workspace_status,
  sample: r.workspace_sample === true,
});
export class WorkspaceContent {
  constructor(private ctx: WorkspaceContext) {}
  async publicPolicies(id?: unknown, db: Pick<Pool, "query"> = this.ctx.pool) {
    if (id) {
      const r = (
        await db.query(
          "SELECT id,slug,version,title,body,owner_label,published_at,effective_at,workspace_status FROM enab.content WHERE id=$1 AND kind='policy' AND slug=ANY($2::text[]) AND workspace_status='approved' AND NOT workspace_sample AND published_at<=clock_timestamp()",
          [this.ctx.id(id), keys],
        )
      ).rows[0];
      if (!r)
        throw new NotFoundException("Không tìm thấy chính sách đã công bố.");
      return [policyRow(r)];
    }
    return (
      await db.query(
        "SELECT DISTINCT ON(slug) id,slug,version,title,body,owner_label,published_at,effective_at,workspace_status FROM enab.content WHERE kind='policy' AND slug=ANY($1::text[]) AND workspace_status='approved' AND NOT workspace_sample AND published_at<=clock_timestamp() AND (ends_at IS NULL OR ends_at>clock_timestamp()) ORDER BY slug,version DESC",
        [keys],
      )
    ).rows.map(policyRow);
  }
  async publicHelp() {
    return (
      await this.ctx.pool.query(
        "SELECT id,help_kind AS kind,help_category AS category,title,body,updated_at,links FROM enab.content WHERE kind='help' AND workspace_status='approved' AND NOT workspace_sample AND published_at<=clock_timestamp() AND (ends_at IS NULL OR ends_at>clock_timestamp()) ORDER BY updated_at DESC,id LIMIT 200",
      )
    ).rows;
  }
  list(actor: string, help = false) {
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "content.moderate");
      return (
        await c.query(
          "SELECT * FROM enab.content WHERE kind=$1 AND ($1='help' OR slug=ANY($2::text[])) ORDER BY updated_at DESC,id LIMIT 200",
          [help ? "help" : "policy", keys],
        )
      ).rows.map((r) =>
        help
          ? {
              ...r,
              kind: r.help_kind,
              category: r.help_category,
              status: r.workspace_status,
              sample: r.workspace_sample === true,
            }
          : policyRow(r),
      );
    });
  }
  create(actor: string, raw: unknown, help = false) {
    const data = help ? validate(helpInput, raw) : validate(policyInput, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "content.moderate");
      const d = data as any;
      const slug = help ? "help-" + crypto.randomUUID() : d.key;
      const version = Number(
        (
          await c.query(
            "SELECT coalesce(max(version),0)+1 AS v FROM enab.content WHERE kind=$1 AND slug=$2",
            [help ? "help" : "policy", slug],
          )
        ).rows[0].v,
      );
      const r = (
        await c.query(
          "INSERT INTO enab.content(kind,slug,version,title,body,workspace_status,owner_label,effective_at,created_by,help_kind,help_category,links) VALUES($1,$2,$3,$4,$5,'draft',$6,$7,$8,$9,$10,$11) RETURNING *",
          [
            help ? "help" : "policy",
            slug,
            version,
            d.title,
            d.body,
            help ? "Nhóm hỗ trợ" : d.owner,
            help ? new Date().toISOString() : d.effectiveAt,
            actor,
            help ? d.kind : null,
            help ? d.category : null,
            JSON.stringify(help ? d.links : []),
          ],
        )
      ).rows[0];
      await this.ctx.audit(
        c,
        actor,
        "content",
        r.id,
        "workspace.content.create",
        { kind: help ? "help" : "policy", version },
      );
      return help
        ? {
            ...r,
            kind: r.help_kind,
            category: r.help_category,
            status: "draft",
          }
        : policyRow(r);
    });
  }
  publish(actor: string, raw: unknown, revision?: unknown) {
    const id = this.ctx.id(raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "content.moderate");
      const r = (
        await c.query("SELECT * FROM enab.content WHERE id=$1 FOR UPDATE", [id])
      ).rows[0];
      if (
        !r ||
        !["help", "policy"].includes(r.kind) ||
        (r.kind === "policy" && !keys.includes(r.slug))
      )
        throw new NotFoundException("Không tìm thấy nội dung.");
      if (r.workspace_sample)
        throw new ConflictException(
          "Nội dung mẫu chỉ được giữ ở nháp. Tạo phiên bản chính thức sau khi rà soát.",
        );
      if (r.workspace_status === "approved") return policyRow(r);
      if (r.workspace_status !== "draft")
        throw new ConflictException("Nội dung không còn là bản nháp.");
      await c.query(
        "UPDATE enab.content SET workspace_status='approved',published_at=greatest(effective_at,clock_timestamp()),reviewed_by=$2,updated_at=clock_timestamp() WHERE id=$1",
        [id, actor],
      );
      await this.ctx.audit(
        c,
        actor,
        "content",
        id,
        "workspace.content.publish",
        { version: r.version, slug: r.slug },
      );
      return { ok: true };
    });
  }
  accept(actor: string, raw: unknown) {
    const d = validate(
      z.object({ policyVersionIds: z.array(z.uuid()).min(1).max(7) }).strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const current = await this.publicPolicies(undefined, c);
      const allowed = new Set(
        current
          .filter((p) => p.policy_key !== "accessibility")
          .map((p) => p.id),
      );
      if (d.policyVersionIds.some((id) => !allowed.has(id)))
        throw new ConflictException(
          "Chính sách đã thay đổi, cần đọc lại phiên bản hiện tại.",
        );
      for (const id of new Set(d.policyVersionIds)) {
        if (
          !(
            await c.query(
              "SELECT id FROM enab.consent WHERE user_id=$1 AND content_id=$2 AND accepted=true",
              [actor, id],
            )
          ).rowCount
        )
          await c.query(
            "INSERT INTO enab.consent(user_id,content_id,accepted) VALUES($1,$2,true)",
            [actor, id],
          );
      }
      return {
        policies: d.policyVersionIds,
        acceptedAt: new Date().toISOString(),
      };
    });
  }
  receipts(actor: string) {
    return this.ctx.tx(
      actor,
      async (c) =>
        (
          await c.query(
            "SELECT content_id,accepted,recorded_at FROM enab.consent WHERE user_id=$1 ORDER BY recorded_at DESC LIMIT 100",
            [actor],
          )
        ).rows,
    );
  }
}
