import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpException,
  Param,
  Patch,
  Post,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import {
  commerceId,
  MAX_CHECKOUT_TOTAL,
  quantitySchema,
} from "@enab/shared/checkout";
import {
  sharedAddInput,
  sharedChangeInput,
  sharedEmptyInput,
  sharedInviteInput,
  sharedRevisionInput,
  type SharedCartSnapshot,
  type SharedCartList,
} from "@enab/shared/shared-cart";
import { validate } from "./account";
import { createAuthGuard, type AuthRequest } from "./auth-context";
import { line, lineSelect } from "./commerce";
import {
  sharedConflict,
  sharedRow,
  sharedSelect,
  sharedSummary,
  sharedVisible,
  requireSharedOwner,
  requireSharedRevision,
  type SharedRow,
} from "./shared-cart-access";
export class SharedCartService {
  constructor(private readonly pool: Pool) {}
  private async tx<T>(
    actor: string,
    work: (c: PoolClient) => Promise<T>,
  ): Promise<T> {
    const c = await this.pool.connect();
    try {
      await c.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
      await c.query("SET LOCAL lock_timeout='5s'");
      await c.query("SET LOCAL statement_timeout='15s'");
      await c.query("SELECT set_config('enab.actor_id',$1,true)", [actor]);
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        "commerce:" + actor,
      ]);
      if (
        !(
          await c.query(
            "SELECT id FROM enab.account WHERE id=$1 AND status='active' FOR SHARE",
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
      if (["40001", "40P01", "23505", "P0001", "23514"].includes(code ?? ""))
        throw sharedConflict(
          "SHARED_CHANGED",
          "Trạng thái hoặc quyền của giỏ vừa thay đổi. Tải lại; nếu chưa nhận được kết quả tạo lời mời, gửi lại cùng mã yêu cầu.",
        );
      if (["42P01", "42703", "42501", "55P03", "57014"].includes(code ?? ""))
        throw new ServiceUnavailableException(
          "Giỏ chia sẻ tạm thời chưa sẵn sàng. Vui lòng thử lại.",
        );
      throw e;
    } finally {
      c.release();
    }
  }
  private async snapshot(
    c: PoolClient,
    actor: string,
    row: SharedRow,
  ): Promise<SharedCartSnapshot> {
    const s = sharedSummary(row, actor),
      readable =
        s.role === "owner" ||
        (s.role === "helper" &&
          ["active", "review", "approved"].includes(s.status));
    const lines = readable
      ? (
          await c.query(
            lineSelect.replace(
              "SELECT k.id",
              "SELECT ci.quantity,ci.selected,k.id",
            ) +
              " JOIN enab.cart_item ci ON ci.sku_id=k.id WHERE ci.cart_id=$1 ORDER BY k.shop_id,k.id",
            [row.cart_id],
          )
        ).rows.map(line)
      : [];
    const completion =
      s.role === "owner" && row.completed_checkout_id
        ? {
            checkoutId: row.completed_checkout_id,
            confirmedBy: row.completed_by!,
            orderNumbers: (
              await c.query<{ order_no: string }>(
                "SELECT order_no::text FROM enab.sales_order WHERE buyer_id=$1 AND checkout_quote_id=$2 ORDER BY order_no",
                [actor, row.completed_checkout_id],
              )
            ).rows.map((r) => r.order_no),
          }
        : null;
    const rawSubtotal = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
    return {
      ...s,
      revision: row.revision,
      submittedRevision: row.submitted_revision,
      approvedRevision: row.approved_revision,
      serverNow: row.now.toISOString(),
      lines,
      subtotal:
        Number.isSafeInteger(rawSubtotal) &&
        rawSubtotal >= 0 &&
        rawSubtotal <= MAX_CHECKOUT_TOTAL
          ? rawSubtotal
          : MAX_CHECKOUT_TOTAL,
      completion,
    };
  }
  private async audit(
    c: PoolClient,
    actor: string,
    id: string,
    action: string,
  ) {
    await c.query(
      "INSERT INTO enab.audit_event(actor_id,action,entity_type,entity_id,correlation_id,result) VALUES($1,$2,'cart_invite',$3,$3,'ok')",
      [actor, action, id],
    );
  }
  private async notice(
    c: PoolClient,
    row: SharedRow,
    event: "invited" | "handoff" | "revoked" | "completed",
  ) {
    const target = event === "handoff" ? row.owner_id : row.helper_id;
    await c.query(
      `INSERT INTO enab.notification(recipient_id,event_key,body,created_at)
   SELECT a.id,$1,$2,clock_timestamp() FROM enab.account a WHERE a.status='active'
    AND (($3::uuid IS NOT NULL AND a.id=$3) OR ($3::uuid IS NULL AND lower(a.email)=lower($4)))
    AND a.email_verified_at IS NOT NULL
   ON CONFLICT(recipient_id,event_key) DO NOTHING`,
      [
        "shared:" +
          row.id +
          ":" +
          event +
          ":" +
          (event === "handoff" ? row.revision : 0),
        JSON.stringify({ kind: "shared_cart", inviteId: row.id, event }),
        target,
        row.email,
      ],
    );
  }
  list(actor: string): Promise<SharedCartList> {
    return this.tx(actor, async (c) => {
      const rows = (
        await c.query<SharedRow>(
          sharedSelect +
            ` WHERE ${sharedVisible.replaceAll("$2", "$1")} ORDER BY i.invited_at DESC,i.id LIMIT 101`,
          [actor],
        )
      ).rows;
      return {
        items: rows.slice(0, 100).map((r) => sharedSummary(r, actor)),
        serverNow: new Date().toISOString(),
        hasMore: rows.length > 100,
      };
    });
  }
  get(actor: string, id: unknown) {
    const key = validate(commerceId, id);
    return this.tx(actor, async (c) =>
      this.snapshot(c, actor, await sharedRow(c, actor, key)),
    );
  }
  async create(actor: string, input: unknown): Promise<SharedCartSnapshot> {
    const v = validate(sharedInviteInput, input);
    const share = await this.tx(actor, async (c) => {
      const old = (
        await c.query<{ id: string; email: string }>(
          "SELECT id,email FROM enab.cart_invite WHERE owner_id=$1 AND request_key=$2",
          [actor, v.requestKey],
        )
      ).rows[0];
      if (old) {
        if (old.email !== v.email)
          throw sharedConflict(
            "KEY_REUSED",
            "Mã gửi lại đã dùng cho email khác.",
          );
        return this.snapshot(c, actor, await sharedRow(c, actor, old.id));
      }
      const me = (
        await c.query<{ email: string; allowed: boolean }>(
          "SELECT email,enab.has_permission(id,'cart.manage',id) AS allowed FROM enab.account WHERE id=$1",
          [actor],
        )
      ).rows[0];
      if (!me.allowed)
        throw new ForbiddenException("Tài khoản không có quyền tạo giỏ.");
      if (me.email.toLowerCase() === v.email)
        throw new BadRequestException("Chọn email của người hỗ trợ khác bạn.");
      const rate = (
        await c.query<{ n: number }>(
          "SELECT count(*)::int n FROM enab.cart_invite WHERE owner_id=$1 AND invited_at>clock_timestamp()-interval '1 day'",
          [actor],
        )
      ).rows[0].n;
      if (rate >= 20)
        throw new HttpException(
          "Tối đa 20 lời mời mỗi ngày. Vui lòng thử lại sau.",
          429,
        );
      const cartId = randomUUID(),
        id = randomUUID();
      await c.query(
        "INSERT INTO enab.cart(id,owner_id,kind) VALUES($1,$2,'shared')",
        [cartId, actor],
      );
      await c.query(
        "INSERT INTO enab.cart_invite(id,cart_id,owner_id,email,request_key,invite_until,expires_at) VALUES($1,$2,$3,$4,$5,clock_timestamp()+interval '24 hours',clock_timestamp()+interval '30 days')",
        [id, cartId, actor, v.email, v.requestKey],
      );
      await this.audit(c, actor, id, "shared.invite");
      return this.snapshot(c, actor, await sharedRow(c, actor, id));
    });
    if (share.status !== "pending") return share;
    try {
      await this.notify(actor, share.id);
      return { ...share, noticeFailed: false };
    } catch {
      return { ...share, noticeFailed: true };
    }
  }
  notify(actor: string, id: unknown) {
    const key = validate(commerceId, id);
    return this.tx(actor, async (c) => {
      const row = await sharedRow(c, actor, key);
      requireSharedOwner(row, actor);
      const status = sharedSummary(row, actor).status;
      if (["revoked", "expired", "completed"].includes(status))
        throw sharedConflict(
          "SHARED_CLOSED",
          "Lời mời đã đóng hoặc hết hạn; không gia hạn khi gửi lại.",
        );
      if (status === "pending") await this.notice(c, row, "invited");
      return { ok: true };
    });
  }
  action(
    actor: string,
    id: unknown,
    action: "accept" | "handoff" | "approve" | "resume" | "revoke",
    input: unknown,
  ) {
    const key = validate(commerceId, id),
      v = ["handoff", "approve", "resume"].includes(action)
        ? validate(sharedRevisionInput, input)
        : validate(sharedEmptyInput, input);
    return this.tx(actor, async (c) => {
      let row = await sharedRow(c, actor, key);
      let s = sharedSummary(row, actor);
      if (action === "revoke") {
        requireSharedOwner(row, actor);
        if (s.status === "completed")
          throw sharedConflict(
            "SHARED_CLOSED",
            "Lượt hỗ trợ đã kết thúc sau khi đặt hàng.",
          );
        if (s.status !== "revoked") {
          await c.query(
            "UPDATE enab.cart SET status='revoked',approved_revision=NULL,approved_at=NULL,approved_by=NULL WHERE id=$1",
            [row.cart_id],
          );
          await c.query(
            "UPDATE enab.cart_invite SET revoked_at=clock_timestamp(),revoked_by=$2,closed_reason='owner_revoked' WHERE id=$1 AND revoked_at IS NULL",
            [key, actor],
          );
          await this.audit(c, actor, key, "shared.revoke");
          await this.notice(c, row, "revoked");
        }
      } else {
        if (["revoked", "expired", "completed"].includes(s.status))
          throw sharedConflict(
            "SHARED_CLOSED",
            "Quyền hỗ trợ đã đóng hoặc hết hạn.",
          );
        if (action === "accept") {
          if (s.role === "owner")
            throw new ForbiddenException("Chủ giỏ không tự nhận lời mời.");
          if (!row.accepted_at) {
            const accepted = await c.query(
              "UPDATE enab.cart_invite SET accepted_at=clock_timestamp(),helper_id=$2 WHERE id=$1 AND accepted_at IS NULL RETURNING id",
              [key, actor],
            );
            if (!accepted.rowCount)
              throw new ForbiddenException("Lời mời không còn khả dụng.");
            await this.audit(c, actor, key, "shared.accept");
          } else if (row.helper_id !== actor)
            throw new ForbiddenException(
              "Chỉ người nhận đã xác minh được chấp nhận.",
            );
        } else {
          requireSharedRevision(row, (v as { revision: number }).revision);
          if (action === "handoff") {
            if (
              !["active", "review", "approved"].includes(s.status) ||
              s.role === "invitee"
            )
              throw new ForbiddenException("Chưa có quyền bàn giao giỏ.");
            const count = (
              await c.query<{ n: number }>(
                "SELECT count(*)::int n FROM enab.cart_item WHERE cart_id=$1",
                [row.cart_id],
              )
            ).rows[0].n;
            if (!count)
              throw sharedConflict(
                "CART_EMPTY",
                "Chỉ bàn giao giỏ đã có sản phẩm.",
              );
            if (s.status === "active") {
              await c.query(
                "UPDATE enab.cart SET status='review',submitted_revision=revision,review_requested_at=clock_timestamp(),approved_revision=NULL,approved_at=NULL,approved_by=NULL WHERE id=$1",
                [row.cart_id],
              );
              await this.audit(c, actor, key, "shared.handoff");
            }
            if (s.role === "helper") await this.notice(c, row, "handoff");
          } else {
            requireSharedOwner(row, actor);
            if (action === "approve") {
              if (
                !["review", "approved"].includes(s.status) ||
                row.submitted_revision !== row.revision
              )
                throw sharedConflict(
                  "SHARED_REVIEW_REQUIRED",
                  "Người hỗ trợ cần bàn giao đúng phiên bản trước.",
                );
              if (s.status !== "approved") {
                await c.query(
                  "UPDATE enab.cart SET approved_revision=revision,approved_at=clock_timestamp(),approved_by=$2 WHERE id=$1",
                  [row.cart_id, actor],
                );
                await this.audit(c, actor, key, "shared.approve");
              }
            } else if (s.status !== "active") {
              if (!["review", "approved"].includes(s.status))
                throw sharedConflict(
                  "SHARED_REVIEW_REQUIRED",
                  "Giỏ chưa được bàn giao.",
                );
              await c.query(
                "UPDATE enab.cart SET status='open',submitted_revision=NULL,review_requested_at=NULL,approved_revision=NULL,approved_at=NULL,approved_by=NULL WHERE id=$1",
                [row.cart_id],
              );
              await this.audit(c, actor, key, "shared.resume");
            }
          }
        }
      }
      row = await sharedRow(c, actor, key);
      return this.snapshot(c, actor, row);
    });
  }
  mutate(
    actor: string,
    id: unknown,
    sku: unknown,
    input: unknown,
    action: "add" | "change" | "remove",
  ) {
    const key = validate(commerceId, id),
      v: { revision: number; skuId?: string; quantity?: number } =
        action === "add"
          ? validate(sharedAddInput, input)
          : action === "change"
            ? validate(sharedChangeInput, input)
            : validate(sharedRevisionInput, input);
    const skuId =
      action === "add"
        ? validate(commerceId, v.skuId)
        : validate(commerceId, sku);
    return this.tx(actor, async (c) => {
      const row = await sharedRow(c, actor, key),
        s = sharedSummary(row, actor);
      requireSharedRevision(row, v.revision);
      if (s.status !== "active" || s.role === "invitee")
        throw sharedConflict(
          "SHARED_CLOSED",
          "Giỏ đã khóa chỉnh sửa, chưa được chấp nhận hoặc quyền đã hết.",
        );
      const old = (
        await c.query<{ quantity: number }>(
          "SELECT quantity FROM enab.cart_item WHERE cart_id=$1 AND sku_id=$2",
          [row.cart_id, skuId],
        )
      ).rows[0];
      if (action !== "add" && !old)
        throw sharedConflict(
          "SHARED_CHANGED",
          "Dòng hàng không còn trong giỏ.",
        );
      if (action === "remove")
        await c.query(
          "DELETE FROM enab.cart_item WHERE cart_id=$1 AND sku_id=$2",
          [row.cart_id, skuId],
        );
      else {
        const quantity =
          validate(quantitySchema, v.quantity) +
          (action === "add" ? (old?.quantity ?? 0) : 0);
        if (quantity > 999)
          throw new BadRequestException("Tối đa 999 sản phẩm mỗi SKU.");
        if (
          !(
            await c.query(
              "SELECT id FROM enab.catalog WHERE id=$1 AND available>=$2",
              [skuId, quantity],
            )
          ).rowCount
        )
          throw sharedConflict(
            "STOCK_CHANGED",
            "Sản phẩm không còn được bán hoặc vượt tồn khả dụng.",
          );
        if (
          !old &&
          (
            await c.query<{ n: number }>(
              "SELECT count(*)::int n FROM enab.cart_item WHERE cart_id=$1",
              [row.cart_id],
            )
          ).rows[0].n >= 100
        )
          throw new BadRequestException("Giỏ tối đa 100 SKU.");
        await c.query(
          "INSERT INTO enab.cart_item(cart_id,sku_id,quantity,selected) VALUES($1,$2,$3,true) ON CONFLICT(cart_id,sku_id) DO UPDATE SET quantity=$3,selected=true",
          [row.cart_id, skuId, quantity],
        );
      }
      return this.snapshot(c, actor, await sharedRow(c, actor, key));
    });
  }
}
export function sharedCartController(pool: Pool) {
  const service = new SharedCartService(pool);
  @Controller("commerce/shared")
  @UseGuards(createAuthGuard(pool))
  class SharedCartController {
    @Get() list(@Req() r: AuthRequest) {
      return service.list(r.auth.id);
    }
    @Post() create(@Req() r: AuthRequest, @Body() b: unknown) {
      return service.create(r.auth.id, b);
    }
    @Get(":id") get(@Req() r: AuthRequest, @Param("id") id: string) {
      return service.get(r.auth.id, id);
    }
    @Post(":id/notify") notify(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      validate(sharedEmptyInput, b);
      return service.notify(r.auth.id, id);
    }
    @Post(":id/accept") accept(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.action(r.auth.id, id, "accept", b);
    }
    @Post(":id/handoff") handoff(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.action(r.auth.id, id, "handoff", b);
    }
    @Post(":id/approve") approve(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.action(r.auth.id, id, "approve", b);
    }
    @Post(":id/resume") resume(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.action(r.auth.id, id, "resume", b);
    }
    @Post(":id/revoke") revoke(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.action(r.auth.id, id, "revoke", b);
    }
    @Post(":id/items") add(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.mutate(r.auth.id, id, null, b, "add");
    }
    @Patch(":id/items/:sku") change(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Param("sku") sku: string,
      @Body() b: unknown,
    ) {
      return service.mutate(r.auth.id, id, sku, b, "change");
    }
    @Delete(":id/items/:sku") remove(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Param("sku") sku: string,
      @Body() b: unknown,
    ) {
      return service.mutate(r.auth.id, id, sku, b, "remove");
    }
  }
  return SharedCartController;
}
