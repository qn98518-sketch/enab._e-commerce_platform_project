import { shopKey } from "../common/demo-shop";
import { Param, Body, Controller, Get, Inject, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { Database } from "../database/database";
import { actor } from "../auth/demo";
import { parse } from "../common/validation";

@Controller("preferences")
export class PreferencesController {
  constructor(@Inject(Database) private readonly database: Database) {}

  @Get("favorites")
  async favorites(@Req() req: Request) {
    const user = actor(req, ["buyer", "seller"]);
    return (
      await this.database.pool.query(
        "SELECT product_id FROM user_favorites WHERE user_id=$1 ORDER BY created_at",
        [user.id],
      )
    ).rows.map((row) => row.product_id);
  }

  @Put("favorites")
  async setFavorite(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["buyer", "seller"]);
    const input = parse(
      z.object({
        id: z.string().trim().min(1).max(120),
        selected: z.boolean(),
      }),
      body,
    );
    if (input.selected)
      await this.database.pool.query(
        "INSERT INTO user_favorites (user_id,product_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
        [user.id, input.id],
      );
    else
      await this.database.pool.query(
        "DELETE FROM user_favorites WHERE user_id=$1 AND product_id=$2",
        [user.id, input.id],
      );
    return { id: input.id, selected: input.selected };
  }

  @Get("follows")
  async follows(@Req() req: Request) {
    const user = actor(req, ["buyer", "seller"]);
    return (
      await this.database.pool.query(
        "SELECT shop_id FROM user_followed_shops WHERE user_id=$1 ORDER BY created_at",
        [user.id],
      )
    ).rows.map((row) => row.shop_id);
  }

  @Get("followers/:shop")
  async followers(@Param("shop") shop: string) {
    const id = await shopKey(this.database.pool, shop);
    const result = await this.database.pool.query(
      "SELECT count(DISTINCT user_id) AS total FROM user_followed_shops WHERE shop_id=$1 OR shop_id=$2",
      [id, id === "demo-seller" ? "Nhà Mây" : id],
    );
    return { count: Number(result.rows[0].total) };
  }

  @Put("follows")
  async setFollow(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["buyer", "seller"]);
    const input = parse(
      z.object({
        id: z.string().trim().min(1).max(120),
        selected: z.boolean(),
      }),
      body,
    );
    input.id = await shopKey(this.database.pool, input.id);
    if (input.selected)
      await this.database.pool.query(
        "INSERT INTO user_followed_shops (user_id,shop_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
        [user.id, input.id],
      );
    else
      await this.database.pool.query(
        "DELETE FROM user_followed_shops WHERE user_id=$1 AND (shop_id=$2 OR shop_id=$3)",
        [user.id, input.id, input.id === "demo-seller" ? "Nhà Mây" : input.id],
      );
    return {
      id: input.id,
      selected: input.selected,
      ...(await this.followers(input.id)),
    };
  }
}
