import { adminQueueSpecs, caseQueueSpecs } from "./queues";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import type { PoolClient, QueryResultRow } from "pg";
import {
  adminScreens,
  adminGroups,
  adminQuery,
  adminDecision,
  adminRoleGrant,
  adminRoleRevoke,
} from "@enab/shared/admin";
import { validate } from "../account";
import { WorkspaceContext } from "../workspace/context";
import { adminTables as domainTables } from "./tables";
import { sourceTables } from "./source-tables";
const adminTables = { ...domainTables, ...sourceTables };
import { portalCommand } from "./command";
export class AdminService {
  constructor(readonly ctx: WorkspaceContext) {}
  async permissions(c: PoolClient, actor: string) {
    const codes = [
      ...new Set([
        ...adminScreens.map((s) => s.permission),
        ...adminGroups.map((g) => "admin." + g.id + ".manage"),
      ]),
    ];
    return (
      await c.query(
        `SELECT code FROM unnest($2::text[]) AS code WHERE enab.has_permission($1,code,NULL)`,
        [actor, codes],
      )
    ).rows.map((r) => r.code as string);
  }
  people(actor: string, raw: unknown) {
    const q = validate(adminQuery, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "system.grant");
      if (q.q.length < 3) return [];
      return (
        await c.query(
          `SELECT id,display_name,email FROM enab.account WHERE status='active' AND closed_at IS NULL AND (strpos(lower(email),lower($1))>0 OR strpos(lower(display_name),lower($1))>0) ORDER BY email,id LIMIT 12`,
          [q.q],
        )
      ).rows;
    });
  }
  access(actor: string, visit?: { session: string; expires: string }) {
    return this.ctx.tx(actor, async (c) => {
      const permissions = await this.permissions(c, actor);
      if (
        visit &&
        (await c.query("SELECT to_regclass('enab.admin_visit') AS ready"))
          .rows[0]?.ready
      ) {
        if (permissions.length) {
          const started = await c.query(
            "INSERT INTO enab.admin_visit(account_id,session_id,expires_at) VALUES($1,$2,$3) ON CONFLICT(session_id) DO NOTHING RETURNING id",
            [actor, visit.session, visit.expires],
          );
          if (started.rowCount)
            await this.ctx.audit(
              c,
              actor,
              "admin_visit",
              started.rows[0].id,
              "admin.session.open",
              {},
            );
          else
            await c.query(
              "UPDATE enab.admin_visit SET seen_at=now() WHERE account_id=$1 AND session_id=$2 AND revoked_at IS NULL AND seen_at<now()-interval '1 minute'",
              [actor, visit.session],
            );
        } else
          await this.ctx.audit(
            c,
            actor,
            "admin_visit",
            actor,
            "admin.access.denied",
            {},
          );
      }
      return {
        permissions,
        screens: adminScreens
          .filter((s) => permissions.includes(s.permission))
          .map((s) => s.id),
      };
    });
  }
  list(actor: string, screen: string, raw: unknown) {
    const t = Object.hasOwn(adminTables, screen)
      ? adminTables[screen]
      : undefined;
    if (!t)
      throw new NotFoundException("Màn này chưa có nguồn dữ liệu quản trị.");
    const q = validate(adminQuery, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, t.permission);
      const search = t.search
        .map((k) => `coalesce(v.${k}::text,'')`)
        .join("||' '||");
      if ((q.ref && !t.reference) || (q.productId && screen !== "variants"))
        throw new BadRequestException("Bộ lọc không áp dụng cho màn này.");
      const filters: unknown[] = [q.q, q.status];
      let where =
        `($1='' OR strpos(lower(${search}),lower($1))>0)` +
        (t.columns.some(([k]) => k === "status")
          ? ` AND ($2='' OR v.status::text=$2)`
          : ` AND $2=''`);
      if (q.ref)
        where +=
          " AND v." + t.reference + "=$" + filters.push(q.ref) + "::uuid";
      if (q.productId)
        where += " AND v.product_id=$" + filters.push(q.productId) + "::uuid";
      const order =
        (t.newest ? "v." + t.newest + " DESC NULLS LAST, " : "") + "v." + t.key;
      const count = await c.query(
        `SELECT count(*)::int AS total FROM (${t.select}) v WHERE ${where}`,
        filters,
      );
      const rows = await c.query(
        `SELECT v.* FROM (${t.select}) v WHERE ${where} ORDER BY ${order} LIMIT $${filters.length + 1} OFFSET $${filters.length + 2}`,
        [...filters, q.size, (q.page - 1) * q.size],
      );
      return {
        columns: t.columns.map(([key, label]) => ({ key, label })),
        items: rows.rows.map((row) => publicAdminRow(screen, row)),
        total: count.rows[0].total,
        page: q.page,
        size: q.size,
        statuses: t.statuses ?? [],
      };
    });
  }
  summary(actor: string) {
    return this.ctx.tx(actor, async (c) => {
      const permissions = await this.permissions(c, actor),
        queues = [];
      const allowed = adminQueueSpecs().filter(([, , permission]) =>
        permissions.includes(permission),
      );
      const cases = caseQueueSpecs().filter(([, , permission]) =>
        permissions.includes(permission),
      );
      if (
        cases.length &&
        (await c.query("SELECT to_regclass('enab.admin_case') AS ready"))
          .rows[0]?.ready
      )
        allowed.push(...cases);
      if (allowed.length) {
        const sql = allowed
          .map(
            ([, , , query], i) =>
              "SELECT " + i + " AS idx, totals.* FROM (" + query + ") totals",
          )
          .join(" UNION ALL ");
        const result = await c.query(sql, sql.includes("$1") ? [actor] : []);
        for (const { idx, pending, total } of result.rows) {
          const [screen, label] = allowed[idx];
          queues.push({ screen, label, pending, total });
        }
        queues.sort((a, b) => b.pending - a.pending);
      }
      return { queues, at: new Date().toISOString() };
    });
  }
  accountStatus(actor: string, id: string, raw: unknown) {
    const b = validate(adminDecision, raw),
      target = this.ctx.id(id);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "account.manage");
      if (target === actor)
        throw new ForbiddenException(
          "Không tự thay đổi trạng thái tài khoản quản trị đang dùng.",
        );
      return this.command(
        c,
        actor,
        b.requestKey,
        { kind: "account-status", id: target, ...b },
        async () => {
          const user = (
            await c.query(
              `SELECT id,status,closed_at FROM enab.account WHERE id=$1 FOR UPDATE`,
              [target],
            )
          ).rows[0];
          if (!user) throw new NotFoundException("Không tìm thấy tài khoản.");
          const privileged = !!(
            await c.query(
              `SELECT 1 FROM enab.account_roles ar JOIN enab.role_permissions rp ON rp.role_code=ar.role_code WHERE ar.user_id=$1 AND rp.permission_code='system.grant' AND ar.revoked_at IS NULL AND (ar.expires_at IS NULL OR ar.expires_at>clock_timestamp())`,
              [target],
            )
          ).rowCount;
          if (privileged)
            throw new ForbiddenException(
              "Tài khoản quản lý cấp quyền cần quy trình độc lập, không khóa qua màn Người mua.",
            );
          if (user.status !== b.expectedStatus)
            throw new ConflictException(
              "Trạng thái tài khoản đã đổi. Tải lại trước khi xử lý.",
            );
          if (user.closed_at || user.status === "closed")
            throw new ConflictException(
              "Không mở lại tài khoản đã đóng qua thao tác này.",
            );
          const status = b.action === "lock" ? "locked" : "active";
          if (user.status === status)
            throw new ConflictException("Tài khoản đã ở trạng thái này.");
          await c.query(
            `UPDATE enab.account SET status=$2,updated_at=clock_timestamp() WHERE id=$1`,
            [target, status],
          );
          await this.ctx.audit(
            c,
            actor,
            "account",
            target,
            "admin.account.status",
            { before: user.status, after: status, reason: b.reason },
          );
          return { id: target, status };
        },
      );
    });
  }
  grant(actor: string, raw: unknown) {
    const b = validate(adminRoleGrant, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "system.grant");
      if (b.userId === actor)
        throw new ForbiddenException("Không tự cấp quyền.");
      const expires = Date.parse(b.expiresAt);
      if (expires <= Date.now() || expires > Date.now() + 366 * 86400000)
        throw new ConflictException(
          "Hạn cấp quyền phải trong tương lai và không quá 366 ngày.",
        );
      return this.command(
        c,
        actor,
        b.requestKey,
        { kind: "role-grant", ...b },
        async () => {
          const r = await c.query(
            `SELECT code FROM enab.roles WHERE code=$1 AND scope='system' AND enabled FOR SHARE`,
            [b.roleCode],
          );
          if (!r.rowCount)
            throw new ConflictException("Vai trò hệ thống không hoạt động.");
          const u = await c.query(
            `SELECT id FROM enab.account WHERE id=$1 AND status='active' AND closed_at IS NULL FOR UPDATE`,
            [b.userId],
          );
          if (!u.rowCount)
            throw new NotFoundException(
              "Tài khoản nhận quyền không hoạt động.",
            );
          const duplicate = await c.query(
            `SELECT id FROM enab.account_roles WHERE user_id=$1 AND role_code=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp())`,
            [b.userId, b.roleCode],
          );
          if (duplicate.rowCount)
            throw new ConflictException("Đã có vai trò còn hiệu lực.");
          const result = (
            await c.query(
              `INSERT INTO enab.account_roles(user_id,role_code,granted_by,expires_at,reason) VALUES($1,$2,$3,$4,$5) RETURNING id,user_id,role_code,expires_at`,
              [b.userId, b.roleCode, actor, b.expiresAt, b.reason],
            )
          ).rows[0];
          await this.ctx.audit(
            c,
            actor,
            "account_roles",
            result.id,
            "admin.role.grant",
            {
              userId: b.userId,
              role: b.roleCode,
              reason: b.reason,
              expiresAt: b.expiresAt,
            },
          );
          return result;
        },
      );
    });
  }
  revoke(actor: string, id: string, raw: unknown) {
    const b = validate(adminRoleRevoke, raw),
      target = this.ctx.id(id);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "system.grant");
      return this.command(
        c,
        actor,
        b.requestKey,
        { kind: "role-revoke", id: target, ...b },
        async () => {
          const r = (
            await c.query(
              `SELECT * FROM enab.account_roles WHERE id=$1 FOR UPDATE`,
              [target],
            )
          ).rows[0];
          if (!r) throw new NotFoundException("Không tìm thấy quyền.");
          if (r.user_id === actor)
            throw new ForbiddenException(
              "Không tự thay đổi quyền của mình qua màn này.",
            );
          if (r.revoked_at) throw new ConflictException("Quyền đã thu hồi.");
          await c.query(
            `UPDATE enab.account_roles SET revoked_at=clock_timestamp(),revoked_by=$2,revoke_reason=$3 WHERE id=$1`,
            [target, actor, b.reason],
          );
          await this.ctx.audit(
            c,
            actor,
            "account_roles",
            target,
            "admin.role.revoke",
            { userId: r.user_id, role: r.role_code, reason: b.reason },
          );
          return { id: target, status: "revoked" };
        },
      );
    });
  }
  private command<T>(
    c: PoolClient,
    actor: string,
    key: string,
    input: unknown,
    work: () => Promise<T>,
  ) {
    return portalCommand(c, "admin_command", actor, key, input, work);
  }
}

function publicAdminRow(screen: string, row: QueryResultRow): QueryResultRow {
  if (screen === "audit") return publicAuditChange(row);
  if (!["b2b-app", "b2b-assessments", "capability-review"].includes(screen))
    return row;
  // Only the named evidence and capacity fields belong in the review panels.
  const { gates, data, ...fields } = row;
  if (screen === "capability-review") {
    const { moq, maxLot, capacity, leadDays, evidence } = data ?? {};
    return { ...fields, data: { moq, maxLot, capacity, leadDays, evidence } };
  }
  const visible = Object.fromEntries(
    ["performance", "identity", "capacity", "commitment"].flatMap((key) => {
      const gate = gates?.[key];
      return gate
        ? [[key, { result: gate.result, evidence: gate.evidence }]]
        : [];
    }),
  );
  return { ...fields, gates: visible };
}

// Audit reasons may contain private free text. Only expose the known state pair.
function publicAuditChange(row: Record<string, unknown>) {
  const { status_change, ...fields } = row;
  const empty = { ...fields, before_status: null, after_status: null };
  if (
    fields.action !== "admin.account.status" ||
    typeof status_change !== "string"
  )
    return empty;
  try {
    const { before, after } = JSON.parse(status_change);
    if (
      (before === "active" && after === "locked") ||
      (before === "locked" && after === "active")
    ) {
      return { ...fields, before_status: before, after_status: after };
    }
  } catch {
    // Older rows used unstructured reasons.
  }
  return empty;
}
