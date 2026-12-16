import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import { actor } from "../auth/demo";
import { parse } from "../common/validation";
import { Database } from "../database/database";

// Only the local demo reads the same static price list as the prototype.
const catalog = z
  .array(
    z.object({
      id: z.string(),
      price: z.int().nonnegative(),
      stock: z.int(),
      shop: z.string(),
    }),
  )
  .parse(
    JSON.parse(
      readFileSync(
        resolve(__dirname, "../../../../apps/web/app/catalog.json"),
        "utf8",
      ),
    ),
  );
const productId = z.string().trim().min(1).max(120);
const cart = z.strictObject({
  code: z.string().trim().toUpperCase().min(1).max(40),
  lines: z
    .array(
      z.strictObject({
        id: productId,
        quantity: z.int().min(1).max(10000),
        price: z.int().nonnegative(),
      }),
    )
    .min(1)
    .max(100),
});
const redemption = cart.extend({
  orderId: z.string().regex(/^EN-[0-9A-F]{8}$/),
  discount: z.int().positive(),
});
const walletQuery = `SELECT v.*,u.order_id, u.used_at,
 CASE WHEN u.order_id IS NOT NULL THEN 'used' WHEN now()>=v.ends_at THEN 'expired'
 WHEN now()<v.starts_at THEN 'upcoming' ELSE 'available' END AS status
 FROM demo_vouchers v LEFT JOIN demo_voucher_uses u ON u.code=v.code AND u.user_id=$1`;

@Controller("preferences")
export class PersonalizationController {
  constructor(@Inject(Database) private readonly database: Database) {}
  @Get("history")
  async history(@Req() req: Request) {
    const user = actor(req, ["buyer", "seller"]);
    await this.database.pool.query(
      "DELETE FROM demo_view_history WHERE viewed_at<=now()-interval '30 days'",
    );
    return (
      await this.database.pool.query(
        "SELECT product_id,viewed_at FROM demo_view_history WHERE user_id=$1 ORDER BY viewed_at DESC,product_id",
        [user.id],
      )
    ).rows;
  }
  @Post("history")
  async view(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["buyer", "seller"]);
    const { id } = parse(z.object({ id: productId }), body);
    await this.database.pool.query(
      "INSERT INTO demo_view_history(user_id,product_id) VALUES ($1,$2) ON CONFLICT(user_id,product_id) DO UPDATE SET viewed_at=clock_timestamp()",
      [user.id, id],
    );
    return { id };
  }
  @Delete("history/:id")
  async remove(@Req() req: Request, @Param("id") id: string) {
    const user = actor(req, ["buyer", "seller"]);
    await this.database.pool.query(
      "DELETE FROM demo_view_history WHERE user_id=$1 AND product_id=$2",
      [user.id, id],
    );
    return { id };
  }
  @Delete("history")
  async clear(@Req() req: Request) {
    const user = actor(req, ["buyer", "seller"]);
    await this.database.pool.query(
      "DELETE FROM demo_view_history WHERE user_id=$1",
      [user.id],
    );
    return { cleared: true };
  }
  @Get("vouchers")
  async wallet(@Req() req: Request) {
    const user = actor(req, ["buyer", "seller"]);
    return (
      await this.database.pool.query(walletQuery + " ORDER BY v.code", [
        user.id,
      ])
    ).rows;
  }
  @Post("vouchers/quote")
  quote(@Req() req: Request, @Body() body: unknown) {
    return this.calculate(
      actor(req, ["buyer", "seller"]).id,
      parse(cart, body),
    );
  }
  @Post("vouchers/redeem")
  redeem(@Req() req: Request, @Body() body: unknown) {
    return this.calculate(
      actor(req, ["buyer", "seller"]).id,
      parse(redemption, body),
    );
  }
  private async calculate(
    user: string,
    input: z.infer<typeof cart> | z.infer<typeof redemption>,
  ) {
    const db = await this.database.pool.connect();
    const { code, lines } = input;
    try {
      await db.query("BEGIN");
      if (new Set(lines.map((l) => l.id)).size !== lines.length)
        throw new ConflictException("Giỏ hàng có sản phẩm trùng.");
      const voucher = (
        await db.query(walletQuery + " WHERE v.code=$2", [user, code])
      ).rows[0];
      if (!voucher) throw new ConflictException("Mã không có trong ví.");
      if ("orderId" in input && voucher.order_id === input.orderId) {
        const previous = await db.query(
          "SELECT discount FROM demo_voucher_uses WHERE user_id=$1 AND code=$2 AND order_id=$3 AND lines=$4::jsonb AND discount=$5",
          [user, code, input.orderId, JSON.stringify(lines), input.discount],
        );
        if (previous.rowCount) {
          await db.query("COMMIT");
          return { code, discount: input.discount };
        }
      }
      if (voucher.status !== "available")
        throw new ConflictException("Mã đã dùng hoặc ngoài thời gian áp dụng.");
      let subtotal = 0n;
      const active =
        (
          await db.query(
            "SELECT status FROM seller_shop_authority WHERE seller_id='demo-seller'",
          )
        ).rows[0]?.status === "active";
      for (const line of lines) {
        const sample = catalog.find((p) => p.id === line.id);
        const product =
          sample ??
          (
            await db.query(
              "SELECT p.product FROM published_products p JOIN seller_shop_authority a ON a.seller_id=p.seller_id WHERE p.active AND a.status='active' AND p.draft_id=$1",
              [line.id],
            )
          ).rows[0]?.product;
        if (
          !product ||
          (sample?.shop === "Nhà Mây" && !active) ||
          product.price !== line.price ||
          product.stock < line.quantity
        )
          throw new ConflictException(
            "Giá hoặc tồn kho đã thay đổi. Kiểm tra lại giỏ hàng.",
          );
        subtotal += BigInt(line.price) * BigInt(line.quantity);
      }
      if (subtotal < BigInt(voucher.minimum))
        throw new ConflictException(
          "Tiền hàng tối thiểu " +
            Number(voucher.minimum).toLocaleString("vi-VN") +
            " đ.",
        );
      const discount = Math.min(
        Number((subtotal * BigInt(voucher.percent)) / 100n),
        Number(voucher.cap),
      );
      if (!discount)
        throw new ConflictException("Không có tiền hàng đủ điều kiện.");
      if ("orderId" in input) {
        if (input.discount !== discount)
          throw new ConflictException("Ưu đãi đã thay đổi. Áp dụng lại mã.");
        const saved = await db.query(
          `INSERT INTO demo_voucher_uses(user_id,code,order_id,lines,discount)
      SELECT $1,code,$3,$4,$5 FROM demo_vouchers WHERE code=$2 AND starts_at<=clock_timestamp() AND ends_at>clock_timestamp()
      ON CONFLICT DO NOTHING RETURNING order_id`,
          [user, code, input.orderId, JSON.stringify(lines), discount],
        );
        if (!saved.rowCount)
          throw new ConflictException("Mã đã dùng hoặc không còn hiệu lực.");
      }
      await db.query("COMMIT");
      return { code, discount };
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
  }
}
