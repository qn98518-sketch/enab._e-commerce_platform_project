import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import { validate } from "../account";
import { workspaceId } from "@enab/shared/workspace";
export type Client = PoolClient;
export class WorkspaceContext {
  constructor(readonly pool: Pool) {}
  id(v: unknown) {
    return validate(workspaceId, v).toLowerCase();
  }
  async permission(c: Client, actor: string, code: string, target?: string) {
    return !!(
      await c.query("SELECT enab.has_permission($1,$2,$3) AS ok", [
        actor,
        code,
        target ?? null,
      ])
    ).rows[0]?.ok;
  }
  async require(c: Client, actor: string, code: string, target?: string) {
    if (!(await this.permission(c, actor, code, target)))
      throw new ForbiddenException(
        "Bạn không có quyền thực hiện thao tác này.",
      );
  }
  async tx<T>(actor: string, work: (c: Client) => Promise<T>): Promise<T> {
    const c = await this.pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SET LOCAL lock_timeout='3s'");
      await c.query("SET LOCAL statement_timeout='15s'");
      await c.query("SELECT set_config('enab.actor_id',$1,true)", [actor]);
      if (
        !(
          await c.query(
            "SELECT id FROM enab.account WHERE id=$1 AND status='active' AND closed_at IS NULL",
            [actor],
          )
        ).rowCount
      )
        throw new ForbiddenException("Tài khoản không còn hoạt động.");
      const value = await work(c);
      await c.query("COMMIT");
      return value;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => undefined);
      if (e instanceof HttpException) throw e;
      const code = (e as { code?: string }).code;
      if (code === "P0002")
        throw new NotFoundException("Không tìm thấy dữ liệu được phép xem.");
      if (code === "42501")
        throw new ForbiddenException(
          "Bạn không có quyền thực hiện thao tác này.",
        );
      if (
        ["23505", "40001", "40P01", "22023", "23514", "P0001"].includes(
          code ?? "",
        )
      )
        throw new ConflictException(
          "Dữ liệu hoặc phiên bản đã thay đổi. Tải lại để đối chiếu trước khi gửi tiếp.",
        );
      throw new ServiceUnavailableException(
        "Chưa thể kết nối hoặc xử lý dữ liệu. Vui lòng thử lại.",
      );
    } finally {
      c.release();
    }
  }
  async shop(
    c: Client,
    actor: string,
    raw: unknown,
    code = "shop.edit",
    lock = false,
  ) {
    const id = raw
      ? this.id(raw)
      : (
          await c.query(
            "SELECT id FROM enab.shop WHERE owner_id=$1 AND status='active' ORDER BY published_at NULLS LAST,id LIMIT 1",
            [actor],
          )
        ).rows[0]?.id;
    if (!id) throw new NotFoundException("Chưa có gian hàng đang hoạt động.");
    await this.require(c, actor, code, id);
    const s = (
      await c.query(
        `SELECT s.* FROM enab.shop s JOIN enab.application a ON a.id=s.application_id JOIN enab.account u ON u.id=s.owner_id WHERE s.id=$1 AND a.status='approved' AND u.status='active' AND u.closed_at IS NULL AND (a.subject_type='individual' OR (a.authority_until>=current_date AND a.details->>'scope'='sell')) ${lock ? "FOR UPDATE OF s" : "FOR SHARE OF s"}`,
        [id],
      )
    ).rows[0];
    if (!s || s.status !== "active")
      throw new ConflictException("Gian hàng chưa được phép hoạt động.");
    return s;
  }
  async audit(
    c: Client,
    actor: string,
    type: string,
    id: string,
    action: string,
    reason: unknown,
    shop?: string,
  ) {
    await c.query(
      "INSERT INTO enab.audit_event(actor_id,action,entity_type,entity_id,correlation_id,result,reason,shop_id,actor_kind) VALUES($1,$2,$3,$4,$5,'ok',$6,$7,'account')",
      [
        actor,
        action,
        type,
        id,
        randomUUID(),
        JSON.stringify(reason),
        shop ?? null,
      ],
    );
  }
  async notify(c: Client, actor: string, key: string, body: unknown) {
    await c.query(
      "INSERT INTO enab.notification(recipient_id,event_key,body) VALUES($1,$2,$3) ON CONFLICT(recipient_id,event_key) DO NOTHING",
      [actor, key, JSON.stringify(body)],
    );
  }
  async events(c: Client, type: string, id: string) {
    return (
      await c.query(
        "SELECT id,action AS kind,reason AS details,created_at FROM enab.audit_event WHERE entity_type=$1 AND entity_id=$2 AND action LIKE 'workspace.%' ORDER BY created_at,id LIMIT 200",
        [type, id],
      )
    ).rows.map((r) => ({ ...r, details: JSON.parse(r.details ?? "{}") }));
  }
}
