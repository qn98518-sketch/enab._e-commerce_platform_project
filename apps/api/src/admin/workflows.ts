import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import {
  caseSpecs,
  caseCommand,
  caseRole,
  casePayload,
  decisionFields,
  type CaseRow,
} from "@enab/shared/admin";
import { validate } from "../account";
import { WorkspaceContext, type Client } from "../workspace/context";
import { portalCommand } from "./command";
import { applyCaseRules } from "./workflow-rules";

const restricted = ["sessions", "community-accounts"];
export class WorkflowService {
  constructor(readonly ctx: WorkspaceContext) {}
  options(actor: string, screen: string) {
    const sources: Record<string, [string, string]> = {
      physical: [
        "support",
        "SELECT id,'teamId' AS field,title||' · '||(data->>'region')||' · '||(data->>'service') AS name FROM enab.admin_case WHERE screen='support-teams' AND status='active' ORDER BY name LIMIT 500",
      ],
      "b2b-invitations": [
        "b2b",
        "SELECT id,'shopId' AS field,name FROM enab.shop WHERE status='active' ORDER BY name LIMIT 500",
      ],
      "ai-photo": [
        "catalog",
        "SELECT p.id,'productId' AS field,s.name||' · '||l.title AS name FROM enab.product p JOIN enab.shop s ON s.id=p.shop_id JOIN enab.listing l ON l.product_id=p.id AND l.status='approved' WHERE p.status='live' ORDER BY l.version DESC LIMIT 500",
      ],
    };
    if (!Object.hasOwn(sources, screen)) throw new NotFoundException();
    const [domain, query] = sources[screen];
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "admin." + domain + ".manage");
      return (await c.query(query)).rows;
    });
  }
  mine(actor: string) {
    return this.ctx.tx(actor, async (c) => {
      const rows = (
        await c.query(
          `SELECT id,screen,created_by,subject_id,title,status,revision,data,reason,updated_at FROM enab.admin_case WHERE subject_id=$1 ORDER BY updated_at DESC LIMIT 100`,
          [actor],
        )
      ).rows;
      const guidance = (
        await c.query(
          `SELECT id,title,data->>'body' AS body FROM enab.admin_case WHERE screen='guidance' AND status='published' ORDER BY updated_at DESC LIMIT 50`,
        )
      ).rows;
      const shops = (
        await c.query(
          "SELECT id,name FROM enab.shop WHERE owner_id=$1 AND status='active' ORDER BY name",
          [actor],
        )
      ).rows;
      const choices = (
        await c.query(
          `SELECT id,'assessmentId' AS field,capability AS name FROM enab.b2b_assessment WHERE submitted_by=$1 AND status IN ('submitted','needs_info')
    UNION ALL SELECT g.id,'grantId',g.capability FROM enab.b2b_grant g JOIN enab.shop s ON s.id=g.shop_id WHERE s.owner_id=$1
    UNION ALL SELECT x.id,'claimId',s.name||' · '||x.kind FROM enab.claim x JOIN enab.shop s ON s.id=x.shop_id WHERE s.owner_id=$1 AND x.status='approved' AND x.withdrawn_at IS NULL AND (x.valid_until IS NULL OR x.valid_until>=current_date)`,
          [actor],
        )
      ).rows;
      const skus = (
        await c.query(
          "SELECT k.id,k.shop_id,k.code AS name,'sku' AS field FROM enab.sku k JOIN enab.shop s ON s.id=k.shop_id WHERE s.owner_id=$1 AND k.active ORDER BY k.code LIMIT 500",
          [actor],
        )
      ).rows;
      return { rows, guidance, shops, choices: [...choices, ...skus] };
    });
  }
  command(actor: string, raw: unknown) {
    const b = validate(caseCommand, raw),
      { screen, action } = b;
    const spec = Object.hasOwn(caseSpecs, screen)
      ? caseSpecs[screen]
      : undefined;
    if (!spec && !restricted.includes(screen))
      throw new NotFoundException("Không hỗ trợ nghiệp vụ này.");
    const create = action === "create";
    if (
      create
        ? b.id || b.revision !== undefined || !b.title
        : !b.id || b.revision === undefined || b.title !== undefined
    )
      throw new BadRequestException(
        "Thiếu mã hoặc phiên bản, hoặc dữ liệu không đúng thao tác.",
      );
    return this.ctx.tx(actor, async (c) => {
      const domain =
        spec?.domain ?? (screen === "sessions" ? "system" : "community");
      const role = spec ? caseRole(screen, action) : "staff";
      if (role === "creator" && spec?.source === "staff") {
        await this.ctx.require(c, actor, "admin." + domain + ".manage");
      }
      const staff =
        role === "staff" ||
        (role === "either" &&
          (await this.ctx.permission(c, actor, "admin." + domain + ".manage")));
      if (staff) {
        await this.ctx.require(c, actor, "admin." + domain + ".read");
        await this.ctx.require(c, actor, "admin." + domain + ".manage");
      }
      return portalCommand(
        c,
        "admin_workflow_command",
        actor,
        b.requestKey,
        b,
        async () => {
          if (!spec)
            return this.restrict(
              c,
              actor,
              screen,
              action,
              b.id!,
              b.revision!,
              b.reason,
            );
          const old: CaseRow | undefined = create
            ? undefined
            : (
                await c.query(
                  "SELECT * FROM enab.admin_case WHERE id=$1 AND screen=$2 FOR UPDATE",
                  [b.id, screen],
                )
              ).rows[0];
          if (!create && !old)
            throw new NotFoundException("Không tìm thấy hồ sơ.");
          if (old && old.revision !== b.revision)
            throw new ConflictException("Hồ sơ đã thay đổi. Tải lại để xử lý.");
          if (
            old &&
            !staff &&
            (role === "creator" ? old.created_by : old.subject_id) !== actor
          )
            throw new ForbiddenException(
              "Chỉ chủ thể liên quan được phản hồi.",
            );
          if (old && staff && old.subject_id === actor)
            throw new ForbiddenException("Không tự xử lý yêu cầu của mình.");
          if (old && old.assigned_to && staff && old.assigned_to !== actor)
            throw new ForbiddenException("Hồ sơ đã giao cho người khác.");
          if (
            old &&
            old.created_by === actor &&
            ["approve", "publish"].includes(action)
          )
            throw new ForbiddenException("Cần người duyệt độc lập.");
          const transitions = old ? spec.steps[old.status] : null;
          const status = create
            ? spec.initial
            : transitions && Object.hasOwn(transitions, action)
              ? transitions[action]
              : undefined;
          if (!status)
            throw new ConflictException("Không thể chuyển trạng thái này.");
          const values = validate(
            casePayload(decisionFields(screen, action)),
            b.fields,
          );
          const data: Record<string, any> = { ...old?.data, ...values };
          const subject = await applyCaseRules(
            this.ctx,
            c,
            actor,
            b,
            old,
            data,
          );
          const saved = create
            ? (
                await c.query(
                  `INSERT INTO enab.admin_case(screen,domain,title,status,created_by,subject_id,data,reason)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,status,revision`,
                  [
                    screen,
                    domain,
                    b.title,
                    status,
                    actor,
                    subject ?? (staff ? null : actor),
                    JSON.stringify(data),
                    b.reason,
                  ],
                )
              ).rows[0]
            : (
                await c.query(
                  `UPDATE enab.admin_case SET status=$2,revision=revision+1,data=$3,reason=$4,assigned_to=coalesce($5::uuid,assigned_to),updated_at=clock_timestamp()
      WHERE id=$1 AND revision=$6 RETURNING id,status,revision`,
                  [
                    old!.id,
                    status,
                    JSON.stringify(data),
                    b.reason,
                    action === "assign" ? actor : null,
                    b.revision,
                  ],
                )
              ).rows[0];
          if (!saved)
            throw new ConflictException("Không thể lưu phiên bản này.");
          await this.ctx.audit(
            c,
            actor,
            "admin_case",
            saved.id,
            "workflow." + screen + "." + action,
            { from: old?.status, status, revision: saved.revision },
          );
          const recipient = subject ?? old?.subject_id;
          if (recipient && recipient !== actor)
            await this.ctx.notify(
              c,
              recipient,
              "workflow." + saved.id + "." + saved.revision,
              {
                kind: "workspace",
                title: "Cập nhật yêu cầu",
                body: "Mở mục Hỗ trợ để xem hồ sơ và phản hồi.",
                caseId: saved.id,
              },
            );
          return saved;
        },
      );
    });
  }
  private async restrict(
    c: Client,
    actor: string,
    screen: string,
    action: string,
    id: string,
    revision: number,
    reason: string,
  ) {
    if (screen === "sessions" && action === "revoke") {
      const r = await c.query(
        "UPDATE enab.admin_visit SET revoked_by=$1,revoked_at=now(),revision=revision+1 WHERE id=$2 AND account_id<>$1 AND revoked_at IS NULL AND expires_at>now() AND revision=$3 RETURNING id",
        [actor, id, revision],
      );
      if (!r.rowCount)
        throw new ConflictException(
          "Phiên đã đổi, hết hạn hoặc thuộc tài khoản hiện tại.",
        );
    } else if (
      screen === "community-accounts" &&
      ["lock", "activate"].includes(action) &&
      actor !== id
    ) {
      const blocked = action === "lock";
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        "community-access:" + id,
      ]);
      const current = (
        await c.query(
          "SELECT blocked,revision FROM enab.community_restriction WHERE account_id=$1 FOR UPDATE",
          [id],
        )
      ).rows[0];
      if (
        (current?.revision ?? 0) !== revision ||
        (current?.blocked ?? false) === blocked
      )
        throw new ConflictException("Trạng thái Community đã đổi.");
      const changed = await c.query(
        `INSERT INTO enab.community_restriction(account_id,blocked,reason,updated_by) SELECT id,$2,$3,$4 FROM enab.account WHERE id=$1 AND status='active' AND closed_at IS NULL
    ON CONFLICT(account_id) DO UPDATE SET blocked=excluded.blocked,updated_by=$4,reason=$3,revision=community_restriction.revision+1,updated_at=now()`,
        [id, blocked, reason, actor],
      );
      if (!changed.rowCount)
        throw new NotFoundException("Thành viên không hoạt động.");
      if (blocked)
        await c.query(
          "UPDATE enab.community_live SET status='cancelled',revision=revision+1 WHERE host_id=$1 AND status IN ('live','paused','approved','submitted')",
          [id],
        );
    } else throw new ForbiddenException("Thao tác không được phép.");
    await this.ctx.audit(
      c,
      actor,
      screen === "sessions" ? "admin_visit" : "community_restriction",
      id,
      "admin." + screen + "." + action,
      { reason },
    );
    return { id, action };
  }
}
