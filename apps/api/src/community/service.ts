import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { z } from "zod";
import type { PoolClient } from "pg";
import {
  communityRecordInput,
  communityModeration,
  communityTagInput,
  communityTagDecision,
  communitySanctionInput,
  communityLiveInput,
} from "@enab/shared/community";
const adminQuery = z
  .object({
    q: z.string().trim().max(120).default(""),
    status: z.string().max(40).default(""),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    size: z.coerce.number().int().min(1).max(100).default(12),
  })
  .strict();
import { validate } from "../account";
import { WorkspaceContext } from "../workspace/context";
import { communityCommand } from "./command";
const manage = "admin.community.manage";
export class CommunityService {
  constructor(readonly ctx: WorkspaceContext) {}
  private async allowed(c: PoolClient, actor: string, scope: string) {
    if (
      (
        await c.query(
          `SELECT id FROM enab.community_sanction WHERE account_id=$1 AND scope=$2 AND revoked_at IS NULL AND expires_at>clock_timestamp()`,
          [actor, scope],
        )
      ).rowCount
    )
      throw new ForbiddenException(
        "Tài khoản đang bị hạn chế thao tác Community trong phạm vi này.",
      );
  }
  private async record(c: PoolClient, id: string, kind?: string, lock = false) {
    await c.query(
      `SELECT ${lock ? "pg_advisory_xact_lock" : "pg_advisory_xact_lock_shared"}(hashtextextended($1,0))`,
      ["community-record:" + this.ctx.id(id)],
    );
    const r = (
      await c.query(`SELECT * FROM enab.community_record WHERE id=$1`, [
        this.ctx.id(id),
      ])
    ).rows[0];
    if (!r || (kind && r.kind !== kind))
      throw new NotFoundException("Không tìm thấy nội dung phù hợp.");
    return r;
  }
  feed(actor: string, raw: unknown) {
    const q = validate(adminQuery, raw);
    return this.ctx.tx(
      actor,
      async (c) =>
        (
          await c.query(
            `SELECT id,kind,title,body,parent_id,group_id,topic_id,created_at FROM enab.community_record p WHERE status='published' AND kind IN('post','group','topic') AND (p.group_id IS NULL OR EXISTS(SELECT 1 FROM enab.community_record g WHERE g.id=p.group_id AND g.kind='group' AND g.status='published')) AND ($1='' OR strpos(lower(title||' '||body),lower($1))>0) ORDER BY created_at DESC,id LIMIT $2 OFFSET $3`,
            [q.q, q.size, (q.page - 1) * q.size],
          )
        ).rows,
    );
  }
  create(actor: string, raw: unknown) {
    const b = validate(communityRecordInput, raw);
    return this.ctx.tx(actor, async (c) =>
      communityCommand(
        c,
        actor,
        b.requestKey,
        { method: "create", ...b },
        async () => {
          await this.allowed(
            c,
            actor,
            b.kind === "comment" ? "comment" : "post",
          );
          if (
            b.targetAccountId &&
            !(
              await c.query(
                `SELECT id FROM enab.account WHERE id=$1 AND status='active' AND closed_at IS NULL`,
                [b.targetAccountId],
              )
            ).rowCount
          )
            throw new ConflictException("Tài khoản chủ thể không hoạt động.");
          if (["topic", "mentor", "partner"].includes(b.kind))
            await this.ctx.require(c, actor, manage);
          if (b.kind === "comment") {
            if (!b.parentId) throw new ConflictException("Cần bài viết gốc.");
            const p = await this.record(c, b.parentId, "post");
            if (p.status !== "published")
              throw new ConflictException("Bài viết chưa công khai.");
            if (b.groupId !== p.group_id)
              throw new ConflictException(
                "Bình luận phải cùng nhóm với bài viết.",
              );
          }
          if (b.kind === "post" && b.topicId) {
            const t = await this.record(c, b.topicId, "topic");
            if (t.status !== "published")
              throw new ConflictException("Chủ đề chưa hoạt động.");
          }
          if (b.groupId) {
            const g = await this.record(c, b.groupId, "group");
            if (
              g.status !== "published" ||
              !(
                await c.query(
                  `SELECT 1 FROM enab.community_membership WHERE group_id=$1 AND account_id=$2 AND status='active'`,
                  [g.id, actor],
                )
              ).rowCount
            )
              throw new ForbiddenException(
                "Cần là thành viên hoạt động của nhóm.",
              );
          }
          if (b.kind === "mentor_request") {
            if (!b.parentId)
              throw new ConflictException("Cần chọn Mentor hoặc Đối tác.");
            const target = await this.record(c, b.parentId);
            if (!["mentor", "partner"].includes(target.kind))
              throw new ConflictException(
                "Không tìm thấy Mentor hoặc Đối tác phù hợp.",
              );
            if (target.status !== "approved")
              throw new ConflictException(
                target.kind === "partner"
                  ? "Đối tác chưa được xác minh."
                  : "Mentor chưa xác minh.",
              );
            if (
              target.kind === "partner" &&
              (
                await c.query(
                  `SELECT 1 FROM enab.community_record WHERE kind='mentor_request' AND author_id=$1 AND parent_id=$2 AND status IN('submitted','assigned')`,
                  [actor, target.id],
                )
              ).rowCount
            )
              throw new ConflictException(
                "Bạn đã gửi yêu cầu kết nối tới đối tác này và yêu cầu đang được xử lý.",
              );
          }
          if (b.kind === "report") {
            if (!b.parentId)
              throw new ConflictException("Cần đối tượng bị báo cáo.");
            const reported = await this.record(c, b.parentId);
            if (
              !["group", "post", "comment"].includes(reported.kind) ||
              reported.status !== "published"
            )
              throw new ConflictException("Nội dung không còn hiển thị.");
            if (b.targetAccountId && b.targetAccountId !== reported.author_id)
              throw new ConflictException(
                "Đối tượng bị báo cáo phải khớp người tạo nội dung gốc.",
              );
            b.targetAccountId = reported.author_id;
          }
          if (b.kind === "appeal") {
            if (!b.parentId) throw new ConflictException("Cần quyết định gốc.");
            const s = (
              await c.query(
                `SELECT * FROM enab.community_sanction WHERE id=$1 AND account_id=$2 AND revoked_at IS NULL AND expires_at>clock_timestamp()`,
                [b.parentId, actor],
              )
            ).rows[0];
            if (!s)
              throw new NotFoundException(
                "Không có quyết định hạn chế của bạn.",
              );
            if (
              (
                await c.query(
                  `SELECT 1 FROM enab.community_record WHERE kind='appeal' AND author_id=$1 AND sanction_id=$2 AND status IN('submitted','assigned')`,
                  [actor, s.id],
                )
              ).rowCount
            )
              throw new ConflictException("Đang có kháng nghị được xử lý.");
          }
          // The original sanction remains a separate immutable reference.
          const parent = b.kind === "appeal" ? null : b.parentId,
            body = b.body;
          const r = (
            await c.query(
              `INSERT INTO enab.community_record(kind,author_id,title,body,parent_id,group_id,topic_id,target_account_id,sanction_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
              [
                b.kind,
                actor,
                b.title,
                body,
                parent,
                b.groupId,
                b.topicId,
                b.targetAccountId,
                b.kind === "appeal" ? b.parentId : null,
              ],
            )
          ).rows[0];
          await this.ctx.audit(
            c,
            actor,
            "community_record",
            r.id,
            "community.submit",
            { kind: b.kind },
          );
          return r;
        },
      ),
    );
  }
  moderate(actor: string, id: string, raw: unknown) {
    const b = validate(communityModeration, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return communityCommand(
        c,
        actor,
        b.requestKey,
        { method: "moderate", id, ...b },
        async () => {
          const r = await this.record(c, id, undefined, true);
          if (r.revision !== b.revision)
            throw new ConflictException("Nội dung đã thay đổi.");
          if (r.author_id === actor)
            throw new ForbiddenException(
              "Không tự duyệt nội dung do mình gửi.",
            );
          const cases = ["mentor_request", "report", "appeal"].includes(r.kind);
          const transitions: Record<string, Record<string, string>> = cases
            ? {
                submitted: { assign: "assigned", reject: "rejected" },
                assigned: { resolve: "resolved", reject: "rejected" },
              }
            : {
                submitted: {
                  publish: "published",
                  approve: ["mentor", "partner"].includes(r.kind)
                    ? "approved"
                    : "published",
                  reject: "rejected",
                },
                published: { hide: "hidden" },
                approved: { hide: "hidden" },
                hidden: {
                  restore: ["mentor", "partner"].includes(r.kind)
                    ? "approved"
                    : "published",
                },
              };
          const status = transitions[r.status]?.[b.action];
          if (!status)
            throw new ConflictException("Thao tác ngoài trạng thái hiện tại.");
          if (r.assigned_to && r.assigned_to !== actor && cases)
            throw new ForbiddenException("Phiếu đã được giao cho người khác.");
          await c.query(
            `UPDATE enab.community_record SET status=$2,reviewed_by=$3,assigned_to=CASE WHEN $4='assign' THEN $3 ELSE assigned_to END,revision=revision+1,reason=$5,updated_at=clock_timestamp() WHERE id=$1`,
            [r.id, status, actor, b.action, b.reason],
          );
          await this.ctx.audit(
            c,
            actor,
            "community_record",
            r.id,
            "community." + status,
            { before: r.status, after: status, reason: b.reason },
          );
          return { id: r.id, status };
        },
      );
    });
  }
  membership(actor: string, id: string, raw: unknown) {
    const b = validate(
      z
        .object({ action: z.enum(["join", "leave"]), requestKey: z.uuid() })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) =>
      communityCommand(
        c,
        actor,
        b.requestKey,
        { method: "membership", id, ...b },
        async () => {
          const g = await this.record(c, id, "group", true);
          if (g.status !== "published")
            throw new ConflictException("Nhóm không hoạt động.");
          const old = (
            await c.query(
              `SELECT * FROM enab.community_membership WHERE group_id=$1 AND account_id=$2 FOR UPDATE`,
              [g.id, actor],
            )
          ).rows[0];
          if (old?.status === "suspended")
            throw new ForbiddenException(
              "Không thể tham gia lại để bỏ qua hạn chế của nhóm.",
            );
          const status = b.action === "join" ? "active" : "left";
          await c.query(
            `INSERT INTO enab.community_membership(group_id,account_id,status) VALUES($1,$2,$3) ON CONFLICT(group_id,account_id) DO UPDATE SET status=excluded.status`,
            [g.id, actor, status],
          );
          return { groupId: g.id, status };
        },
      ),
    );
  }
  tag(actor: string, raw: unknown) {
    const b = validate(communityTagInput, raw);
    return this.ctx.tx(actor, async (c) =>
      communityCommand(
        c,
        actor,
        b.requestKey,
        { method: "tag", ...b },
        async () => {
          if (
            (
              await c.query(
                "SELECT 1 FROM enab.community_tag WHERE account_id=$1 AND kind=$2 AND status IN ('submitted','approved','needs_info')",
                [actor, b.kind],
              )
            ).rowCount
          )
            throw new ConflictException(
              "Bạn đã có hồ sơ loại này. Xem trạng thái xác minh.",
            );
          if (Date.parse(b.consentUntil) <= Date.now())
            throw new ConflictException("Đồng thuận phải còn hiệu lực.");
          if (b.kind === "support_center") {
            if (
              !b.applicationId ||
              !(
                await c.query(
                  `SELECT id FROM enab.application WHERE id=$1 AND applicant_id=$2 AND retired_at IS NULL AND subject_type='organization' AND status='approved'`,
                  [b.applicationId, actor],
                )
              ).rowCount
            )
              throw new ConflictException(
                "Trung tâm cần hồ sơ tổ chức đã duyệt đúng chủ thể.",
              );
          }
          const r = (
            await c.query(
              `INSERT INTO enab.community_tag(account_id,kind,application_id,evidence_ref,consent_version,consent_until) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,status,revision`,
              [
                actor,
                b.kind,
                b.applicationId,
                b.evidenceRef,
                b.consentVersion,
                b.consentUntil,
              ],
            )
          ).rows[0];
          return r;
        },
      ),
    );
  }
  tagDecision(actor: string, id: string, raw: unknown) {
    const b = validate(communityTagDecision, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return communityCommand(
        c,
        actor,
        b.requestKey,
        { method: "tag-decision", id, ...b },
        async () => {
          const t = (
            await c.query(
              `SELECT * FROM enab.community_tag WHERE id=$1 FOR UPDATE`,
              [this.ctx.id(id)],
            )
          ).rows[0];
          if (!t) throw new NotFoundException("Không có yêu cầu tag.");
          if (t.account_id === actor)
            throw new ForbiddenException("Không tự duyệt tag.");
          if (t.revision !== b.revision)
            throw new ConflictException("Tag đã thay đổi.");
          if (
            b.decision === "revoke"
              ? t.status !== "approved"
              : !["submitted", "needs_info"].includes(t.status)
          )
            throw new ConflictException("Trạng thái tag không phù hợp.");
          if (
            b.decision === "approve" &&
            (!b.validUntil ||
              Date.parse(b.validUntil) <= Date.now() ||
              Date.parse(b.validUntil) > Date.parse(t.consent_until))
          )
            throw new ConflictException("Hiệu lực tag không vượt đồng thuận.");
          const status =
            b.decision === "approve"
              ? "approved"
              : b.decision === "reject"
                ? "rejected"
                : b.decision === "needs_info"
                  ? "needs_info"
                  : "revoked";
          await c.query(
            `UPDATE enab.community_tag SET status=$2,reviewed_by=$3,reason=$4,valid_until=coalesce($5,valid_until),revision=revision+1 WHERE id=$1`,
            [t.id, status, actor, b.reason, b.validUntil ?? null],
          );
          if (status === "revoked")
            await c.query(
              `UPDATE enab.community_live SET status='cancelled',revision=revision+1 WHERE tag_id=$1 AND status IN('submitted','approved','live','paused')`,
              [t.id],
            );
          await this.ctx.audit(
            c,
            actor,
            "community_tag",
            t.id,
            "community.tag." + status,
            { reason: b.reason, consentVersion: t.consent_version },
          );
          return { id: t.id, status };
        },
      );
    });
  }
  sanction(actor: string, raw: unknown) {
    const b = validate(communitySanctionInput, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return communityCommand(
        c,
        actor,
        b.requestKey,
        { method: "sanction", ...b },
        async () => {
          if (b.accountId === actor)
            throw new ForbiddenException("Không tự ra quyết định hạn chế.");
          if (Date.parse(b.expiresAt) <= Date.now())
            throw new ConflictException("Thời hạn hạn chế không hợp lệ.");
          const r = await this.record(c, b.caseId, "report", true);
          if (r.target_account_id !== b.accountId)
            throw new ConflictException(
              "Đối tượng hạn chế không khớp hồ sơ báo cáo.",
            );
          if (!["assigned", "resolved"].includes(r.status))
            throw new ConflictException(
              "Cần tiếp nhận và kiểm tra hồ sơ trước quyết định.",
            );
          const s = (
            await c.query(
              `INSERT INTO enab.community_sanction(account_id,scope,case_id,expires_at,reason,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
              [b.accountId, b.scope, r.id, b.expiresAt, b.reason, actor],
            )
          ).rows[0];
          if (b.scope === "live")
            await c.query(
              `UPDATE enab.community_live SET status='paused',revision=revision+1 WHERE host_id=$1 AND status='live'`,
              [b.accountId],
            );
          await this.ctx.audit(
            c,
            actor,
            "community_sanction",
            s.id,
            "community.sanction.create",
            { scope: b.scope, expiresAt: b.expiresAt, reason: b.reason },
          );
          return s;
        },
      );
    });
  }
  revokeSanction(actor: string, id: string, raw: unknown) {
    const b = validate(
      z
        .object({
          reason: z.string().trim().min(10).max(2000),
          requestKey: z.uuid(),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return communityCommand(
        c,
        actor,
        b.requestKey,
        { method: "sanction-revoke", id, ...b },
        async () => {
          const r = (
            await c.query(
              `SELECT * FROM enab.community_sanction WHERE id=$1 FOR UPDATE`,
              [this.ctx.id(id)],
            )
          ).rows[0];
          if (!r) throw new NotFoundException("Không có quyết định.");
          if (r.account_id === actor)
            throw new ForbiddenException("Không tự gỡ hạn chế.");
          if (r.revoked_at)
            throw new ConflictException("Quyết định đã thu hồi.");
          await c.query(
            `UPDATE enab.community_sanction SET revoked_at=clock_timestamp(),revoked_by=$2 WHERE id=$1`,
            [r.id, actor],
          );
          await this.ctx.audit(
            c,
            actor,
            "community_sanction",
            r.id,
            "community.sanction.revoke",
            { reason: b.reason },
          );
          return { id: r.id, revoked: true };
        },
      );
    });
  }
  private async tagValid(c: PoolClient, host: string, id: string) {
    const t = (
      await c.query(
        `SELECT id FROM enab.community_tag WHERE id=$1 AND account_id=$2 AND status='approved' AND valid_until>clock_timestamp() AND consent_until>clock_timestamp()`,
        [id, host],
      )
    ).rows[0];
    if (!t)
      throw new ConflictException(
        "Host chưa có tag riêng Community còn hiệu lực.",
      );
    await this.allowed(c, host, "live");
    return t;
  }
  live(actor: string, raw: unknown) {
    const b = validate(communityLiveInput, raw);
    return this.ctx.tx(actor, async (c) =>
      communityCommand(
        c,
        actor,
        b.requestKey,
        { method: "live", ...b },
        async () => {
          await this.tagValid(c, actor, b.tagId);
          if (Date.parse(b.startsAt) <= Date.now())
            throw new ConflictException("Cần lịch live trong tương lai.");
          return (
            await c.query(
              `INSERT INTO enab.community_live(host_id,tag_id,title,description,starts_at,ends_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
              [actor, b.tagId, b.title, b.description, b.startsAt, b.endsAt],
            )
          ).rows[0];
        },
      ),
    );
  }
  liveDecision(actor: string, id: string, raw: unknown) {
    const b = validate(communityModeration, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, manage);
      return communityCommand(
        c,
        actor,
        b.requestKey,
        { method: "live-decision", id, ...b },
        async () => {
          const l = (
            await c.query(
              `SELECT * FROM enab.community_live WHERE id=$1 FOR UPDATE`,
              [this.ctx.id(id)],
            )
          ).rows[0];
          if (!l) throw new NotFoundException("Không có phiên live.");
          if (l.host_id === actor)
            throw new ForbiddenException("Host không tự duyệt lịch.");
          if (l.revision !== b.revision)
            throw new ConflictException("Phiên live đã đổi.");
          const next: Record<string, Record<string, string>> = {
            submitted: { approve: "approved", reject: "rejected" },
            live: { hide: "paused", resolve: "ended" },
            paused: { reject: "cancelled", resolve: "ended" },
          };
          const status = next[l.status]?.[b.action];
          if (!status)
            throw new ConflictException("Thao tác không phù hợp phiên live.");
          if (status === "approved")
            await this.tagValid(c, l.host_id, l.tag_id);
          await c.query(
            `UPDATE enab.community_live SET status=$2,reviewed_by=$3,reason=$4,revision=revision+1 WHERE id=$1`,
            [l.id, status, actor, b.reason],
          );
          await this.ctx.audit(
            c,
            actor,
            "community_live",
            l.id,
            "community.live." + status,
            { reason: b.reason },
          );
          return { id: l.id, status };
        },
      );
    });
  }
  startLive(_actor: string, _id: string) {
    throw new ServiceUnavailableException(
      "Chưa cấu hình nhà cung cấp livestream. Không thể báo đang phát hoặc nhận Donate/đấu giá.",
    );
  }
}
