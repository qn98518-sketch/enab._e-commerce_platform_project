import { Body, ConflictException, Controller, Get, Inject, NotFoundException, Param, Patch, Post, Req } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request } from "express";
import { z } from "zod";
import { Database } from "../database/database";
import { actor } from "../auth/demo";
import { parse } from "../common/validation";

const localImage = z.string().trim().max(300).refine((value) => !value || /^\/(?!\/)[^\s]*$/.test(value), "Use a local image path");
const profile = z.object({ name: z.string().trim().min(1).max(120), introduction: z.string().trim().max(2000), contact: z.string().trim().max(500), shippingPolicy: z.string().trim().max(2000), returnPolicy: z.string().trim().max(2000), logo: localImage, banner: localImage });

@Controller("shops")
export class ShopAuthorityController {
  constructor(@Inject(Database) private readonly database: Database) {}

  @Get("profile")
  async profile(@Req() req: Request) {
    const user = actor(req, ["seller", "reviewer"]);
    const sellerId = user.role === "seller" ? user.id : "demo-seller";
    const result = await this.database.pool.query("SELECT * FROM shop_profiles WHERE seller_id=$1", [sellerId]);
    if (!result.rowCount) throw new NotFoundException();
    return result.rows[0];
  }

  @Get(":sellerId/profile")
  async publicProfile(@Param("sellerId") sellerId: string) {
    const result = await this.database.pool.query("SELECT p.published FROM shop_profiles p JOIN seller_shop_authority s ON s.seller_id=p.seller_id WHERE p.seller_id=$1 AND s.status='active'", [sellerId]);
    if (!result.rowCount) throw new NotFoundException();
    return result.rows[0].published;
  }

  @Patch("profile")
  async save(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const input = parse(z.object({ revision: z.number().int().positive(), data: profile }), body);
    const result = await this.database.pool.query("UPDATE shop_profiles SET draft=$1,revision=revision+1,updated_at=now() WHERE seller_id=$2 AND revision=$3 RETURNING *", [JSON.stringify(input.data), user.id, input.revision]);
    if (!result.rowCount) throw new ConflictException("The shop profile changed; reload before saving");
    return result.rows[0];
  }

  @Post("profile/submit")
  async submit(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const input = parse(z.object({ revision: z.number().int().positive() }), body);
    const result = await this.database.pool.query("UPDATE shop_profiles SET pending=draft,pending_revision=revision,decision_reason=NULL,updated_at=now() WHERE seller_id=$1 AND revision=$2 AND pending IS NULL RETURNING *", [user.id, input.revision]);
    if (!result.rowCount) throw new ConflictException("The profile changed or is already under review");
    return result.rows[0];
  }

  @Post(":sellerId/profile/decision")
  async decideProfile(@Req() req: Request, @Param("sellerId") sellerId: string, @Body() body: unknown) {
    actor(req, ["reviewer"]);
    const input = parse(z.object({ action: z.enum(["approved", "rejected"]), reason: z.string().trim().max(2000).default("") }), body);
    if (input.action === "rejected" && !input.reason) throw new ConflictException("A reason is required");
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query("UPDATE shop_profiles SET published=CASE WHEN $1='approved' THEN pending ELSE published END,pending=NULL,pending_revision=NULL,decision_reason=$2,updated_at=now() WHERE seller_id=$3 AND pending IS NOT NULL RETURNING *", [input.action, input.reason || null, sellerId]);
      if (!result.rowCount) throw new ConflictException("There is no profile awaiting review");
      await client.query("INSERT INTO notifications (id,user_id,title,target) VALUES ($1,$2,$3,$4)", [randomUUID(), sellerId, "Hồ sơ gian hàng đã có kết quả duyệt", "/review?focus=shop"]);
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
  }

  @Get(":sellerId/status")
  async status(@Param("sellerId") sellerId: string) {
    const result = await this.database.pool.query("SELECT status FROM seller_shop_authority WHERE seller_id=$1", [sellerId]);
    if (!result.rowCount) throw new NotFoundException();
    return result.rows[0];
  }

  @Post(":sellerId/status")
  async update(@Req() req: Request, @Param("sellerId") sellerId: string, @Body() body: unknown) {
    actor(req, ["reviewer"]);
    const data = parse(z.object({ status: z.enum(["active", "suspended", "revoked"]), reason: z.string().trim().min(1).max(2000) }), body);
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query("UPDATE seller_shop_authority SET status=$1,reason=$2,updated_at=now() WHERE seller_id=$3 RETURNING *", [data.status, data.reason, sellerId]);
      if (!result.rowCount) throw new NotFoundException();
      await client.query("INSERT INTO notifications (id,user_id,title,target) VALUES ($1,$2,$3,$4)", [randomUUID(), sellerId, "Trạng thái quyền bán của gian hàng đã thay đổi", "/review?focus=shop"]);
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
  }
}
