import {
  officialPolicies,
  acceptOrderPolicies,
} from "./workspace/policy-checkout";
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpException,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import type { Pool, PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import {
  allocateDiscount,
  cancelOrderInput,
  cartAddInput,
  cartChangeInput,
  cartDeleteInput,
  checkoutInput,
  commerceId,
  MAX_CHECKOUT_TOTAL,
  moneyNumber,
  percentDiscount,
  placeCheckoutInput,
  cartPriceInput,
  type BuyerOrder,
  type CartLine,
  type CartSnapshot,
  type CheckoutInput,
  type CheckoutQuote,
  type CheckoutState,
  type PlaceResult,
  type QuoteGroup,
  type CartPrice,
} from "@enab/shared/checkout";
import { createAuthGuard, type AuthRequest } from "./auth-context";
import { validate } from "./account";
import { approvedSharedCart } from "./shared-cart-access";

type Row = Record<string, unknown>;
const fail = (
  code: string,
  message: string,
  fields?: { field: string; message: string }[],
) => new ConflictException({ code, message, fields });
export const lineSelect = `SELECT k.id AS "skuId",coalesce(k.legacy_id,k.id::text) AS "productId",k.shop_id AS "shopId",s.name AS "shopName",
 coalesce(c.title,k.code) AS name,k.variant,coalesce(c.object_key,k.image_key) AS image,
 k.price AS "unitPrice",greatest(k.stock-k.held,0) AS available,(c.id IS NOT NULL AND s.profile->>'sellerPaused' IS DISTINCT FROM 'true') AS purchasable
 FROM enab.sku k JOIN enab.shop s ON s.id=k.shop_id LEFT JOIN enab.catalog c ON c.id=k.id`;
const iso = (v: unknown) => new Date(v as string).toISOString();
function image(v: unknown): string | null {
  if (typeof v !== "string") return null;
  if (/^https:\/\//.test(v) || (/^\//.test(v) && !v.startsWith("//"))) return v;
  const base = process.env.PRODUCT_IMAGE_BASE_URL;
  return base
    ? base.replace(/\/$/, "") +
        "/" +
        v.split("/").map(encodeURIComponent).join("/")
    : null;
}
export function line(r: Row): CartLine {
  const published = r.purchasable === true;
  return {
    skuId: String(r.skuId),
    productId: String(published ? r.productId : r.skuId),
    shopId: String(r.shopId),
    shopName: published ? String(r.shopName) : "Gian hàng không khả dụng",
    name: published ? String(r.name) : "Sản phẩm không còn được bán",
    variant: published && r.variant !== null ? String(r.variant) : null,
    image: published ? image(r.image) : null,
    quantity: Number(r.quantity),
    selected: r.selected === true,
    unitPrice: published ? moneyNumber(r.unitPrice) : 0,
    available: published ? Number(r.available) : 0,
    purchasable: published,
  };
}
export function quoteChanges(
  old: CheckoutQuote,
  next: CheckoutQuote,
): string[] {
  const changes: string[] = [];
  if (
    JSON.stringify((old.policies ?? []).map((p) => p.id)) !==
    JSON.stringify((next.policies ?? []).map((p) => p.id))
  )
    changes.push("Chính sách đã đổi; cần xem và xác nhận phiên bản mới.");
  if (old.revision !== next.revision)
    changes.push("Các dòng hoặc lựa chọn trong giỏ đã thay đổi.");
  const before = new Map(
    old.groups.flatMap((g) => g.lines).map((l) => [l.skuId, l]),
  );
  for (const l of next.groups.flatMap((g) => g.lines)) {
    const b = before.get(l.skuId);
    if (!b) changes.push(`${l.name}: dòng mới được chọn.`);
    else {
      if (
        b.name !== l.name ||
        b.variant !== l.variant ||
        b.shopId !== l.shopId ||
        b.shopName !== l.shopName
      )
        changes.push(
          `${l.name}: thông tin sản phẩm, biến thể hoặc gian hàng đã thay đổi.`,
        );
      if (b.quantity !== l.quantity)
        changes.push(
          `${l.name}: số lượng đổi từ ${b.quantity} thành ${l.quantity}.`,
        );
      if (b.unitPrice !== l.unitPrice)
        changes.push(
          `${l.name}: giá đổi từ ${b.unitPrice.toLocaleString("vi-VN")} ₫ thành ${l.unitPrice.toLocaleString("vi-VN")} ₫.`,
        );
      if (b.discount !== l.discount)
        changes.push(`${l.name}: phần giảm giá được phân bổ đã thay đổi.`);
      if (
        l.available < l.quantity ||
        (b.available < b.quantity && l.available !== b.available)
      )
        changes.push(`${l.name}: tồn khả dụng hiện còn ${l.available}.`);
      if (b.purchasable !== l.purchasable)
        changes.push(`${l.name}: quyền bán đã thay đổi.`);
      before.delete(l.skuId);
    }
  }
  for (const l of before.values())
    changes.push(`${l.name}: không còn trong danh sách xác nhận.`);
  if (old.input.code !== next.input.code || old.discount !== next.discount)
    changes.push("Mã giảm giá hoặc số tiền giảm đã thay đổi.");
  if (old.shipping !== next.shipping || old.extraFees !== next.extraFees)
    changes.push("Phí giao hàng hoặc phí bổ sung đã thay đổi.");
  if (old.total !== next.total && !changes.length)
    changes.push("Tổng phải trả đã thay đổi.");
  changes.push(...next.issues.filter((v) => !changes.includes(v)));
  return changes;
}

export class CommerceService {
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
      const active = await c.query(
        "SELECT id FROM enab.account WHERE id=$1 AND status='active' FOR SHARE",
        [actor],
      );
      if (!active.rowCount)
        throw new ForbiddenException("Tài khoản không thể mua hàng.");
      const value = await work(c);
      await c.query("COMMIT");
      return value;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => undefined);
      if (e instanceof HttpException) throw e;
      const code = (e as { code?: string }).code;
      if (["40001", "40P01", "23505", "P0001"].includes(code ?? ""))
        throw fail(
          "DATA_CHANGED",
          "Dữ liệu vừa thay đổi. Hãy tải lại trạng thái hoặc rà soát báo giá; gửi lại cùng mã yêu cầu nếu chưa nhận được kết quả.",
        );
      if (["42P01", "42703", "42501", "55P03", "57014"].includes(code ?? ""))
        throw new ServiceUnavailableException(
          "Dịch vụ mua hàng tạm thời chưa sẵn sàng. Nội dung chưa xác nhận vẫn được giữ.",
        );
      throw e;
    } finally {
      c.release();
    }
  }
  private async basket(c: PoolClient, actor: string) {
    await c.query(
      `INSERT INTO enab.cart(owner_id,kind) SELECT $1,'personal' WHERE NOT EXISTS
      (SELECT FROM enab.cart WHERE owner_id=$1 AND kind='personal' AND status='open') ON CONFLICT DO NOTHING`,
      [actor],
    );
    return (
      await c.query<{ id: string; revision: number }>(
        "SELECT id,revision FROM enab.cart WHERE owner_id=$1 AND kind='personal' AND status='open' FOR UPDATE",
        [actor],
      )
    ).rows[0];
  }
  private async cartSnapshot(
    c: PoolClient,
    actor: string,
  ): Promise<CartSnapshot> {
    const b = await this.basket(c, actor);
    const rows = await c.query<Row>(
      lineSelect.replace("SELECT k.id", "SELECT ci.quantity,ci.selected,k.id") +
        " JOIN enab.cart_item ci ON ci.sku_id=k.id WHERE ci.cart_id=$1 ORDER BY k.shop_id,k.id",
      [b.id],
    );
    const lines = rows.rows.map(line);
    const selectedTotal = lines
      .filter((l) => l.selected)
      .reduce((n, l) => n + l.unitPrice * l.quantity, 0);
    return {
      ownerId: actor,
      id: b.id,
      revision: b.revision,
      lines,
      selectedSubtotal:
        Number.isSafeInteger(selectedTotal) &&
        selectedTotal >= 0 &&
        selectedTotal <= MAX_CHECKOUT_TOTAL
          ? selectedTotal
          : MAX_CHECKOUT_TOTAL,
    };
  }
  cart(actor: string) {
    return this.tx(actor, (c) => this.cartSnapshot(c, actor));
  }
  add(actor: string, raw: unknown) {
    const v = validate(cartAddInput, raw);
    return this.tx(actor, async (c) => {
      const b = await this.basket(c, actor),
        existing = await c.query<{ quantity: number }>(
          "SELECT quantity FROM enab.cart_item WHERE cart_id=$1 AND sku_id=$2",
          [b.id, v.skuId],
        );
      const qty = (existing.rows[0]?.quantity ?? 0) + v.quantity;
      if (qty > 999)
        throw new BadRequestException("Tối đa 999 sản phẩm cho mỗi SKU.");
      if (
        !existing.rowCount &&
        (
          await c.query<{ n: number }>(
            "SELECT count(*)::int n FROM enab.cart_item WHERE cart_id=$1",
            [b.id],
          )
        ).rows[0].n >= 100
      )
        throw new BadRequestException("Giỏ hàng tối đa 100 SKU.");
      const available = await c.query(
        "SELECT id FROM enab.catalog WHERE id=$1 AND available>=$2",
        [v.skuId, qty],
      );
      if (!available.rowCount)
        throw fail(
          "STOCK_CHANGED",
          "Sản phẩm không còn được bán hoặc số lượng vượt tồn khả dụng.",
        );
      await c.query(
        "INSERT INTO enab.cart_item(cart_id,sku_id,quantity,selected) VALUES($1,$2,$3,true) ON CONFLICT(cart_id,sku_id) DO UPDATE SET quantity=$3,selected=true",
        [b.id, v.skuId, qty],
      );
      return this.cartSnapshot(c, actor);
    });
  }
  change(actor: string, id: unknown, raw: unknown, remove = false) {
    const sku = validate(commerceId, id),
      v = remove
        ? validate(cartDeleteInput, raw)
        : validate(cartChangeInput, raw);
    return this.tx(actor, async (c) => {
      const b = await this.basket(c, actor);
      if (b.revision !== v.revision)
        throw fail(
          "CART_CHANGED",
          "Giỏ đã được thay đổi ở phiên khác. Hãy tải lại trước khi sửa.",
        );
      const current = (
        await c.query<{ quantity: number; selected: boolean }>(
          "SELECT quantity,selected FROM enab.cart_item WHERE cart_id=$1 AND sku_id=$2",
          [b.id, sku],
        )
      ).rows[0];
      if (!current)
        throw new NotFoundException("Dòng hàng không còn trong giỏ của bạn.");
      if (remove)
        await c.query(
          "DELETE FROM enab.cart_item WHERE cart_id=$1 AND sku_id=$2",
          [b.id, sku],
        );
      else {
        const change = validate(cartChangeInput, raw),
          qty = change.quantity ?? current.quantity,
          selected = change.selected ?? current.selected;
        if (change.quantity !== undefined || selected) {
          if (
            !(
              await c.query(
                "SELECT id FROM enab.catalog WHERE id=$1 AND available>=$2",
                [sku, qty],
              )
            ).rowCount
          )
            throw fail(
              "STOCK_CHANGED",
              "Số lượng vượt tồn hoặc sản phẩm không còn được bán. Bạn vẫn có thể bỏ chọn hoặc xóa dòng.",
            );
        }
        await c.query(
          "UPDATE enab.cart_item SET quantity=$3,selected=$4 WHERE cart_id=$1 AND sku_id=$2",
          [b.id, sku, qty, selected],
        );
      }
      return this.cartSnapshot(c, actor);
    });
  }
  private async calculate(
    c: PoolClient,
    actor: string,
    input: Pick<
      CheckoutInput,
      | "source"
      | "items"
      | "delivery"
      | "code"
      | "sharedInviteId"
      | "sharedRevision"
    > &
      Partial<Pick<CheckoutInput, "recipient" | "addressId">>,
    lock = false,
    removeInvalidVoucher = false,
  ): Promise<CartPrice> {
    const v = { ...input };
    if (v.addressId) {
      const a = (
        await c.query<{
          recipient: string;
          phone: string;
          city: string;
          detail: string;
          ward: string;
        }>(
          "SELECT recipient,phone,city,detail,coalesce(ward_name,'') AS ward FROM enab.address WHERE id=$1 AND account_id=$2",
          [v.addressId, actor],
        )
      ).rows[0];
      if (
        !a ||
        !v.recipient ||
        a.recipient !== v.recipient.name ||
        a.phone !== v.recipient.phone ||
        a.city !== v.recipient.city ||
        a.ward !== (v.recipient.ward ?? "") ||
        a.detail !== v.recipient.address
      )
        throw fail(
          "ADDRESS_CHANGED",
          "Địa chỉ đã chọn đã bị xóa hoặc thay đổi. Vui lòng chọn hoặc nhập lại địa chỉ.",
          [{ field: "addressId", message: "Kiểm tra lại địa chỉ nhận hàng." }],
        );
    }
    let cartId: string | null = null,
      revision: number | null = null,
      requested: { skuId: string; quantity: number }[];
    if (v.source === "shared") {
      if (!v.sharedInviteId || v.sharedRevision === undefined)
        throw new BadRequestException("Thiếu giỏ chia sẻ đã duyệt.");
      const b = await approvedSharedCart(
        c,
        actor,
        v.sharedInviteId,
        v.sharedRevision,
      );
      cartId = b.cart_id;
      revision = b.revision;
      requested = (
        await c.query<{ skuId: string; quantity: number }>(
          `SELECT sku_id AS "skuId",quantity FROM enab.cart_item WHERE cart_id=$1 AND selected ORDER BY sku_id`,
          [cartId],
        )
      ).rows;
    } else if (v.source === "personal") {
      const b = await this.basket(c, actor);
      cartId = b.id;
      revision = b.revision;
      requested = (
        await c.query<{ skuId: string; quantity: number }>(
          `SELECT sku_id AS "skuId",quantity FROM enab.cart_item WHERE cart_id=$1 AND selected ORDER BY sku_id`,
          [b.id],
        )
      ).rows;
    } else requested = v.items!;
    if (!requested.length)
      throw fail("CART_EMPTY", "Chọn ít nhất một sản phẩm để tiếp tục.");
    if (requested.length > 100)
      throw new BadRequestException("Tối đa 100 SKU mỗi lần đặt.");
    const ids = requested.map((l) => l.skuId);
    if (lock)
      await c.query(
        "SELECT id FROM enab.sku WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE",
        [ids],
      );
    const rows = (
      await c.query<Row>(
        lineSelect + " WHERE k.id=ANY($1::uuid[]) ORDER BY k.shop_id,k.id" + (lock ? " FOR SHARE OF s" : ""),
        [ids],
      )
    ).rows;
    if (rows.length !== requested.length)
      throw fail(
        "ITEM_CHANGED",
        "Có sản phẩm không còn tồn tại. Hãy kiểm tra lại giỏ.",
      );
    if (v.source === "buy_now" && rows.some((r) => r.purchasable !== true))
      throw fail(
        "ITEM_CHANGED",
        "Sản phẩm mua ngay không còn được phép bán. Hãy chọn lại sản phẩm công khai.",
      );
    const quantities = new Map(requested.map((l) => [l.skuId, l.quantity]));
    const lines = rows.map((r) =>
      line({ ...r, quantity: quantities.get(String(r.skuId)), selected: true }),
    );
    const issues = lines.flatMap((l) =>
      !l.purchasable
        ? [`${l.name}: sản phẩm hoặc gian hàng không còn được phép bán.`]
        : l.quantity > l.available
          ? [`${l.name}: yêu cầu ${l.quantity}, tồn khả dụng ${l.available}.`]
          : [],
    );
    const safeMoney = (value: number) => {
      if (
        !Number.isSafeInteger(value) ||
        value < 0 ||
        value > MAX_CHECKOUT_TOTAL
      )
        throw new BadRequestException(
          "Giá trị đơn vượt giới hạn hỗ trợ. Vui lòng giảm số lượng hoặc tách đơn.",
        );
      return value;
    };
    const subtotal = safeMoney(
      lines.reduce((n, l) => n + safeMoney(l.unitPrice * l.quantity), 0),
    );
    const serverNow = (
      await c.query<{ now: Date }>("SELECT clock_timestamp() AS now")
    ).rows[0].now;
    const now = new Date(serverNow).getTime();
    let voucherId: string | null = null,
      reduction = 0,
      eligible: number[] = lines.map(() => 0);
    if (v.code) {
      // A voucher row lock serializes quotas/budgets across buyers at final confirmation.
      const promo = (
        await c.query<Row>(
          "SELECT * FROM enab.voucher WHERE code=$1" +
            (lock ? " FOR UPDATE" : ""),
          [v.code],
        )
      ).rows[0];
      let valid =
        !!promo &&
        promo.enabled === true &&
        promo.suspended_reason === null &&
        promo.published_at !== null;
      if (promo) {
        valid =
          valid &&
          Date.parse(iso(promo.starts_at)) <= now &&
          Date.parse(iso(promo.ends_at)) > now;
        const scoped = (
          await c.query<{ sku_id: string }>(
            "SELECT sku_id FROM enab.voucher_sku WHERE voucher_id=$1",
            [promo.id],
          )
        ).rows.map((r) => r.sku_id);
        eligible = lines.map((l) =>
          (!promo.shop_id || promo.shop_id === l.shopId) &&
          (!scoped.length || scoped.includes(l.skuId))
            ? l.unitPrice * l.quantity
            : 0,
        );
        const base = moneyNumber(eligible.reduce((a, b) => a + b, 0));
        reduction = percentDiscount(
          base,
          Number(promo.percent_off),
          moneyNumber(promo.max_discount),
        );
        valid = valid && base >= moneyNumber(promo.min_spend) && reduction > 0;
        const usage = (
          await c.query<{ uses: string; mine: string; spent: string }>(
            `SELECT count(DISTINCT coalesce(o.checkout_quote_id,o.id)) AS uses,
          count(DISTINCT coalesce(o.checkout_quote_id,o.id)) FILTER(WHERE u.buyer_id=$2) AS mine,coalesce(sum(u.amount),0) AS spent
          FROM enab.voucher_use u JOIN enab.sales_order o ON o.id=u.order_id WHERE u.voucher_id=$1 AND u.status IN ('held','redeemed')`,
            [promo.id, actor],
          )
        ).rows[0];
        valid =
          valid &&
          (promo.max_uses === null ||
            Number(usage.uses) < Number(promo.max_uses)) &&
          (promo.per_user_limit === null ||
            Number(usage.mine) < Number(promo.per_user_limit)) &&
          (promo.budget_vnd === null ||
            BigInt(usage.spent) + BigInt(reduction) <=
              BigInt(String(promo.budget_vnd)));
      }
      if (!valid) {
        if (!removeInvalidVoucher)
          throw new BadRequestException({
            code: "VOUCHER_INVALID",
            message:
              "Mã giảm giá không hợp lệ, hết hạn hoặc không còn đủ điều kiện.",
            fields: [
              { field: "code", message: "Kiểm tra mã và điều kiện áp dụng." },
            ],
          });
        v.code = "";
        reduction = 0;
      } else voucherId = String(promo!.id);
    }
    const portions = allocateDiscount(eligible, reduction),
      groups: QuoteGroup[] = [];
    for (const [i, l] of lines.entries()) {
      let g = groups.find((g) => g.shopId === l.shopId);
      if (!g) {
        g = {
          shopId: l.shopId,
          shopName: l.shopName,
          lines: [],
          subtotal: 0,
          shipping: v.delivery === "express" ? 40000 : 25000,
          discount: 0,
          extraFees: 0,
          total: 0,
        };
        groups.push(g);
      }
      g.lines.push({
        ...l,
        lineTotal: l.unitPrice * l.quantity,
        discount: portions[i],
      });
      g.subtotal += l.unitPrice * l.quantity;
      g.discount += portions[i];
    }
    for (const g of groups)
      g.total = safeMoney(g.subtotal - g.discount + g.shipping + g.extraFees);
    return {
      id: randomUUID(),
      createdAt: iso(serverNow),
      expiresAt: new Date(now + 600000).toISOString(),
      source: v.source,
      cartId,
      revision,
      code: v.code,
      groups,
      subtotal,
      shipping: groups.reduce((n, g) => n + g.shipping, 0),
      discount: reduction,
      extraFees: 0,
      total: safeMoney(groups.reduce((n, g) => n + g.total, 0)),
      voucherId,
      canConfirm: !issues.length,
      issues,
    };
  }
  private async build(
    c: PoolClient,
    actor: string,
    input: CheckoutInput,
    lock = false,
    removeInvalidVoucher = false,
  ): Promise<CheckoutQuote> {
    const { code, ...priced } = await this.calculate(
      c,
      actor,
      input,
      lock,
      removeInvalidVoucher,
    );
    return {
      ...priced,
      input: { ...input, code },
      policies: await officialPolicies(c),
    };
  }
  price(actor: string, raw: unknown) {
    const v = validate(cartPriceInput, raw);
    return this.tx(actor, (c) =>
      this.calculate(c, actor, { ...v, source: "personal" }),
    );
  }
  private async saveQuote(c: PoolClient, actor: string, q: CheckoutQuote) {
    const rate = (
      await c.query<{ n: number }>(
        "SELECT count(*)::int n FROM enab.checkout_quote WHERE buyer_id=$1 AND created_at>clock_timestamp()-interval '1 hour'",
        [actor],
      )
    ).rows[0].n;
    if (rate >= 120)
      throw new HttpException(
        "Bạn tạo báo giá quá nhanh. Vui lòng thử lại sau.",
        429,
      );
    await c.query(
      "INSERT INTO enab.checkout_quote(id,buyer_id,snapshot,expires_at) VALUES($1,$2,$3,$4)",
      [q.id, actor, JSON.stringify(q), q.expiresAt],
    );
  }
  preview(actor: string, raw: unknown) {
    const v = validate(checkoutInput, raw);
    return this.tx(actor, async (c) => {
      const q = await this.build(c, actor, v);
      await this.saveQuote(c, actor, q);
      return q;
    });
  }
  async ordersIn(
    c: PoolClient,
    actor: string,
    quoteId?: string,
    orderIds?: string[],
  ): Promise<BuyerOrder[]> {
    const orders = (
      await c.query<Row>(
        `SELECT o.*,coalesce((SELECT p.status FROM enab.payment p WHERE p.order_id=o.id ORDER BY p.created_at DESC LIMIT 1),'unpaid') AS payment_status
      FROM enab.sales_order o WHERE buyer_id=$1 AND ($2::uuid IS NULL OR checkout_quote_id=$2) AND ($3::uuid[] IS NULL OR id=ANY($3::uuid[])) ORDER BY created_at DESC,id LIMIT 100`,
        [actor, quoteId ?? null, orderIds ?? null],
      )
    ).rows;
    const items = orders.length
      ? (
          await c.query<Row>(
            "SELECT * FROM enab.order_item WHERE order_id=ANY($1::uuid[]) ORDER BY order_id,sku_id",
            [orders.map((o) => o.id)],
          )
        ).rows
      : [];
    return orders.map((o) => ({
      id: String(o.id),
      policies: (o.policy_snapshot ?? []) as BuyerOrder["policies"],
      number: String(o.order_no),
      checkoutId: o.checkout_quote_id ? String(o.checkout_quote_id) : null,
      shopId: String(o.shop_id),
      shopName: String(o.shop_name_snapshot ?? "Gian hàng"),
      status: String(o.status),
      paymentStatus: String(o.payment_status) as BuyerOrder["paymentStatus"],
      method: o.method as BuyerOrder["method"],
      createdAt: iso(o.created_at),
      recipient: o.recipient as BuyerOrder["recipient"],
      invoice: (o.invoice ?? null) as BuyerOrder["invoice"],
      delivery: String(o.delivery),
      subtotal: moneyNumber(o.subtotal),
      shipping: moneyNumber(o.shipping),
      discount: moneyNumber(o.discount),
      extraFees: moneyNumber(o.extra_fees),
      total: moneyNumber(o.total),
      lines: items
        .filter((l) => l.order_id === o.id)
        .map((l) => ({
          id: String(l.id),
          code: String(l.sku_code_snapshot ?? l.sku_id),
          skuId: String(l.sku_id),
          name: String(l.item_name),
          variant: l.variant === null ? null : String(l.variant),
          quantity: Number(l.quantity),
          unitPrice: moneyNumber(l.unit_price),
          discount: moneyNumber(l.allocated_discount ?? 0),
          image: image(l.image_key),
        })),
    }));
  }
  orders(actor: string) {
    return this.tx(actor, (c) => this.ordersIn(c, actor));
  }
  state(actor: string, rawId: unknown): Promise<CheckoutState> {
    const id = validate(commerceId, rawId);
    return this.tx(actor, async (c) => {
      const q = (
        await c.query<{ snapshot: CheckoutQuote; placed_at: Date | null }>(
          "SELECT snapshot,placed_at FROM enab.checkout_quote WHERE id=$1 AND buyer_id=$2",
          [id, actor],
        )
      ).rows[0];
      if (!q)
        throw new NotFoundException("Không tìm thấy lần xác nhận mua của bạn.");
      return q.placed_at
        ? {
            status: "placed",
            checkoutId: id,
            orders: await this.ordersIn(c, actor, id),
          }
        : { status: "ready", quote: q.snapshot };
    });
  }
  place(actor: string, raw: unknown): Promise<PlaceResult> {
    const v = validate(placeCheckoutInput, raw);
    return this.tx(actor, async (c) => {
      const q = (
        await c.query<{
          snapshot: CheckoutQuote;
          placed_at: Date | null;
          request_key: string | null;
        }>(
          "SELECT snapshot,placed_at,request_key FROM enab.checkout_quote WHERE id=$1 AND buyer_id=$2 FOR UPDATE",
          [v.quoteId, actor],
        )
      ).rows[0];
      if (!q) throw new NotFoundException("Không tìm thấy báo giá của bạn.");
      const used = (
        await c.query<{ id: string }>(
          "SELECT id FROM enab.checkout_quote WHERE buyer_id=$1 AND request_key=$2",
          [actor, v.requestKey],
        )
      ).rows[0];
      if (used && used.id !== v.quoteId)
        throw fail("KEY_REUSED", "Mã xác nhận đã dùng cho một lần mua khác.");
      if (q.placed_at)
        return {
          status: "placed",
          checkoutId: v.quoteId,
          orders: await this.ordersIn(c, actor, v.quoteId),
        };
      if (
        !(
          await c.query<{ allowed: boolean }>(
            "SELECT enab.has_permission($1,'order.place',$1) AS allowed",
            [actor],
          )
        ).rows[0].allowed
      )
        throw new ForbiddenException("Tài khoản không có quyền đặt hàng.");
      if (!q.snapshot.input.recipient.ward?.trim())
        throw fail(
          "ADDRESS_INCOMPLETE",
          "Bổ sung phường/xã và rà soát lại thông tin nhận hàng.",
          [{ field: "recipient.ward", message: "Nhập phường/xã nhận hàng." }],
        );
      const fresh = await this.build(c, actor, q.snapshot.input, true, true),
        changes = quoteChanges(q.snapshot, fresh);
      if (Date.parse(fresh.createdAt) >= Date.parse(q.snapshot.expiresAt))
        changes.unshift("Báo giá đã hết hạn; cần xác nhận báo giá mới.");
      if (changes.length || !fresh.canConfirm) {
        await this.saveQuote(c, actor, fresh);
        return { status: "changed", quote: fresh, changes };
      }
      await acceptOrderPolicies(
        c,
        actor,
        fresh.policies ?? [],
        v.policyVersionIds,
      );
      // Batch writes keep round-trips bounded even when a checkout spans many shops.
      const plans = fresh.groups.map((g) => ({ ...g, id: randomUUID() }));
      const orderIds = plans.map((g) => g.id);
      const itemRows = plans.flatMap((g) =>
        g.lines.map((l) => ({
          order_id: g.id,
          shop_id: g.shopId,
          sku_id: l.skuId,
          item_name: l.name,
          variant: l.variant,
          image_key: l.image,
          unit_price: l.unitPrice,
          quantity: l.quantity,
          allocated_discount: l.discount,
        })),
      );
      const held = await c.query(
        `UPDATE enab.sku k SET held=k.held+x.quantity
        FROM jsonb_to_recordset($1::jsonb) x(sku_id uuid,quantity integer)
        WHERE k.id=x.sku_id AND k.active AND k.stock-k.held>=x.quantity RETURNING k.id`,
        [JSON.stringify(itemRows)],
      );
      if (held.rowCount !== itemRows.length)
        throw fail(
          "STOCK_CHANGED",
          "Không còn đủ tồn cho toàn bộ lần mua. Chưa tạo đơn nào.",
        );
      await c.query(
        `INSERT INTO enab.sales_order(id,buyer_id,shop_id,request_key,request_hash,source,cart_id,cart_revision,voucher_id,recipient,invoice,delivery,method,subtotal,shipping,discount,extra_fees,checkout_quote_id,fee_breakdown,policy_snapshot)
        SELECT x.id,$2,x.shop_id,$3||':'||x.shop_id::text,$4,$5,$6,$7,CASE WHEN x.discount>0 THEN $8::uuid ELSE NULL END,$9::jsonb,$10::jsonb,$11,'cod',x.subtotal,x.shipping,x.discount,x.extra_fees,$12,
        jsonb_build_object('shipping',x.shipping,'additionalTax',0,'other',0,'policy','phase1-cod-v1'),$13::jsonb
        FROM jsonb_to_recordset($1::jsonb) x(id uuid,shop_id uuid,subtotal bigint,shipping bigint,discount bigint,extra_fees bigint)`,
        [
          JSON.stringify(
            plans.map((g) => ({
              id: g.id,
              shop_id: g.shopId,
              subtotal: g.subtotal,
              shipping: g.shipping,
              discount: g.discount,
              extra_fees: g.extraFees,
            })),
          ),
          actor,
          v.requestKey,
          v.quoteId,
          fresh.source,
          fresh.cartId,
          fresh.revision,
          fresh.voucherId,
          JSON.stringify(fresh.input.recipient),
          fresh.input.invoice ? JSON.stringify(fresh.input.invoice) : null,
          fresh.input.delivery,
          v.quoteId,
          JSON.stringify(fresh.policies ?? []),
        ],
      );
      await c.query(
        `INSERT INTO enab.order_item(order_id,shop_id,sku_id,item_name,variant,image_key,unit_price,quantity,allocated_discount,sku_code_snapshot)
        SELECT x.order_id,x.shop_id,x.sku_id,x.item_name,x.variant,x.image_key,x.unit_price,x.quantity,x.allocated_discount,k.code
        FROM jsonb_to_recordset($1::jsonb) x(order_id uuid,shop_id uuid,sku_id uuid,item_name text,variant text,image_key text,unit_price bigint,quantity integer,allocated_discount bigint)
        JOIN enab.sku k ON k.id=x.sku_id`,
        [JSON.stringify(itemRows)],
      );
      // COD stock commitments last until cancellation/fulfilment; there is no online-payment expiry.
      await c.query(
        "INSERT INTO enab.reservation(item_id,expires_at,status) SELECT id,'9999-12-31T00:00:00Z','held' FROM enab.order_item WHERE order_id=ANY($1::uuid[])",
        [orderIds],
      );
      await c.query(
        `INSERT INTO enab.inventory_event(sku_id,item_id,actor_id,event_key,action,stock_delta,held_delta)
        SELECT sku_id,id,$2,'hold:'||id,'hold',0,quantity FROM enab.order_item WHERE order_id=ANY($1::uuid[])`,
        [orderIds, actor],
      );
      if (fresh.voucherId)
        await c.query(
          `INSERT INTO enab.voucher_use(order_id,voucher_id,buyer_id,amount,status)
        SELECT id,voucher_id,buyer_id,discount,'held' FROM enab.sales_order WHERE id=ANY($1::uuid[]) AND discount>0`,
          [orderIds],
        );
      await c.query(
        "INSERT INTO enab.order_event(order_id,event_key,actor_id,status) SELECT id,'created',buyer_id,'pending' FROM enab.sales_order WHERE id=ANY($1::uuid[])",
        [orderIds],
      );
      await c.query(
        "INSERT INTO enab.outbox(event_key,topic,entity_id,correlation_id) SELECT 'order.created:'||id,'order.created',id,$2 FROM enab.sales_order WHERE id=ANY($1::uuid[])",
        [orderIds, v.quoteId],
      );
      for (const orderId of plans.map((g) => g.id))
        await c.query("SELECT enab.tag_order_notifications($1)", [orderId]);
      if (fresh.cartId && fresh.source === "personal")
        await c.query(
          "DELETE FROM enab.cart_item WHERE cart_id=$1 AND sku_id=ANY($2::uuid[]) AND selected",
          [
            fresh.cartId,
            fresh.groups.flatMap((g) => g.lines.map((l) => l.skuId)),
          ],
        );
      await c.query(
        "UPDATE enab.checkout_quote SET placed_at=clock_timestamp(),request_key=$3 WHERE id=$1 AND buyer_id=$2",
        [v.quoteId, actor, v.requestKey],
      );
      if (fresh.source === "shared" && fresh.cartId) {
        await c.query(
          "UPDATE enab.cart SET status='completed',completed_checkout_id=$2,completed_by=$3,completed_at=clock_timestamp() WHERE id=$1",
          [fresh.cartId, v.quoteId, actor],
        );
        const closedInvites = (
          await c.query<{ id: string; helper_id: string | null }>(
            "UPDATE enab.cart_invite SET revoked_at=clock_timestamp(),revoked_by=$2,closed_reason='completed' WHERE cart_id=$1 AND revoked_at IS NULL RETURNING id,helper_id",
            [fresh.cartId, actor],
          )
        ).rows;
        for (const inv of closedInvites)
          if (inv.helper_id)
            await c.query(
              `INSERT INTO enab.notification(recipient_id,event_key,body,created_at)
               SELECT a.id,$1,$2,clock_timestamp() FROM enab.account a
               WHERE a.id=$3 AND a.status='active' AND a.email_verified_at IS NOT NULL
               ON CONFLICT(recipient_id,event_key) DO NOTHING`,
              [
                "shared:" + inv.id + ":completed:0",
                JSON.stringify({
                  kind: "shared_cart",
                  inviteId: inv.id,
                  event: "completed",
                }),
                inv.helper_id,
              ],
            );
        await c.query(
          "INSERT INTO enab.audit_event(actor_id,action,entity_type,entity_id,correlation_id,result) VALUES($1,'shared.complete','cart',$2,$3,'ok')",
          [actor, fresh.cartId, v.quoteId],
        );
      }
      return {
        status: "placed",
        checkoutId: v.quoteId,
        orders: await this.ordersIn(c, actor, v.quoteId),
      };
    });
  }
  cancel(actor: string, rawId: unknown, raw: unknown) {
    const id = validate(commerceId, rawId),
      v = validate(cancelOrderInput, raw);
    return this.tx(actor, async (c) => {
      const row = (
        await c.query<{
          status: string;
          checkout_quote_id: string | null;
          voucher_id: string | null;
        }>(
          "SELECT status,checkout_quote_id,voucher_id FROM enab.sales_order WHERE id=$1 AND buyer_id=$2 FOR UPDATE",
          [id, actor],
        )
      ).rows[0];
      if (!row) throw new NotFoundException("Không tìm thấy đơn của bạn.");
      if (row.status !== "cancelled") {
        if (
          !["pending", "confirmed", "processing"].includes(row.status) ||
          (
            await c.query(
              "SELECT 1 FROM enab.shipment WHERE order_id=$1 AND handed_over_at IS NOT NULL LIMIT 1",
              [id],
            )
          ).rowCount
        )
          throw new ConflictException({
            code: "ORDER_CHANGED",
            currentStatus: row.status,
            message:
              "Đơn đã chuyển trạng thái hoặc đã bàn giao. Tải lại đơn để theo dõi; có thể yêu cầu hậu mãi sau khi nhận hàng.",
          });
        const toCancel = [id];
        if (row.checkout_quote_id) {
          const siblings = (
            await c.query<{
              id: string;
              status: string;
              voucher_id: string | null;
              handed_over: boolean;
            }>(
              `SELECT o.id,o.status,o.voucher_id,
                EXISTS(SELECT 1 FROM enab.shipment s WHERE s.order_id=o.id AND s.handed_over_at IS NOT NULL) AS handed_over
               FROM enab.sales_order o
               WHERE o.checkout_quote_id=$1 AND o.buyer_id=$2 ORDER BY o.id FOR UPDATE OF o`,
              [row.checkout_quote_id, actor],
            )
          ).rows;
          const remaining = siblings.filter(
            (s) => s.id !== id && s.status !== "cancelled",
          );
          const voucherId =
            row.voucher_id ??
            remaining.find((s) => s.voucher_id !== null)?.voucher_id ??
            null;
          if (voucherId && remaining.length) {
            const voucher = (
              await c.query<{
                id: string;
                shop_id: string | null;
                min_spend: string;
              }>(
                "SELECT id,shop_id,min_spend FROM enab.voucher WHERE id=$1",
                [voucherId],
              )
            ).rows[0];
            if (voucher && BigInt(voucher.min_spend) > 0n) {
              const eligible = BigInt(
                (
                  await c.query<{ eligible: string }>(
                    `SELECT coalesce(sum(i.unit_price * i.quantity),0)::text AS eligible
                     FROM enab.order_item i JOIN enab.sales_order o ON o.id=i.order_id
                     WHERE o.id=ANY($1::uuid[])
                       AND ($2::uuid IS NULL OR o.shop_id=$2)
                       AND (NOT EXISTS(SELECT 1 FROM enab.voucher_sku vs WHERE vs.voucher_id=$3)
                         OR EXISTS(SELECT 1 FROM enab.voucher_sku vs WHERE vs.voucher_id=$3 AND vs.sku_id=i.sku_id))`,
                    [
                      remaining.map((s) => s.id),
                      voucher.shop_id,
                      voucher.id,
                    ],
                  )
                ).rows[0]?.eligible ?? "0",
              );
              if (eligible < BigInt(voucher.min_spend)) {
                const blockedSibling = remaining.find(
                  (s) =>
                    !["pending", "confirmed", "processing"].includes(
                      s.status,
                    ) || s.handed_over,
                );
                if (blockedSibling)
                  throw new ConflictException({
                    code: "VOUCHER_MIN_SPEND",
                    message:
                      "Không thể hủy lẻ đơn này vì các đơn còn lại không còn đạt giá trị tối thiểu của mã giảm giá. Vui lòng liên hệ hỗ trợ.",
                  });
                for (const s of remaining) toCancel.push(s.id);
              }
            }
          }
        }
        // Trigger guard_order_status records the cancelled order_event and outbox atomically.
        for (const orderId of toCancel) {
          await c.query(
            "UPDATE enab.sales_order SET status='cancelled',cancel_reason=$3 WHERE id=$1 AND buyer_id=$2",
            [orderId, actor, v.reason],
          );
          await c.query("SELECT enab.tag_order_notifications($1)", [orderId]);
        }
      }
      return { ok: true };
    });
  }
}
export function commerceController(pool: Pool) {
  const service = new CommerceService(pool);
  @Controller("commerce")
  @UseGuards(createAuthGuard(pool))
  class CommerceController {
    @Get("cart") cart(@Req() r: AuthRequest) {
      return service.cart(r.auth.id);
    }
    @Post("cart/items") add(@Req() r: AuthRequest, @Body() b: unknown) {
      return service.add(r.auth.id, b);
    }
    @Post("cart/price") price(@Req() r: AuthRequest, @Body() b: unknown) {
      return service.price(r.auth.id, b);
    }
    @Patch("cart/items/:id") change(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.change(r.auth.id, id, b);
    }
    @Delete("cart/items/:id") remove(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.change(r.auth.id, id, b, true);
    }
    @Post("quotes") preview(@Req() r: AuthRequest, @Body() b: unknown) {
      return service.preview(r.auth.id, b);
    }
    @Post("checkouts") async place(
      @Req() r: AuthRequest,
      @Body() b: unknown,
      @Res({ passthrough: true }) response: Response,
    ) {
      const v = await service.place(r.auth.id, b);
      if (v.status === "changed") response.status(409);
      return v;
    }
    @Get("checkouts/:id") state(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return service.state(r.auth.id, id);
    }
    @Get("orders") orders(@Req() r: AuthRequest) {
      return service.orders(r.auth.id);
    }
    @Post("orders/:id/cancel") cancel(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.cancel(r.auth.id, id, b);
    }
  }
  return CommerceController;
}
