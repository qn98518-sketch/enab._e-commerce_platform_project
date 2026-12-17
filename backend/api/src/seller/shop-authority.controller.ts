import { BadRequestException, Body, ConflictException, Controller, Get, Inject, NotFoundException, Param, Patch, Post, Req } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request } from "express";
import { z } from "zod";
import { Database } from "../database/database";
import { actor } from "../auth/demo";
import { parse } from "../common/validation";

const limits = {
 shippingPolicy:["Giao trong 1–3 ngày","Giao trong 4–7 ngày"],
 returnPolicy:["Đổi trả trong 7 ngày","Đổi trả trong 14 ngày"],
 contact:["Tin nhắn trên sàn","Trung tâm hỗ trợ của sàn"]
};
const fields={shippingPolicy:"Chính sách vận chuyển",returnPolicy:"Chính sách đổi trả",contact:"Thông tin liên hệ"};
function validatePolicy(data:Record<keyof typeof limits,string>){
 for(const field of Object.keys(limits) as (keyof typeof limits)[]){
 if(data[field]&&!limits[field].includes(data[field]))throw new BadRequestException(fields[field]+" không phù hợp. Chọn một phương án mẫu của sàn.");
 }
}
const localImage = z.string().trim().max(700000).refine(value=>!value || /^\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(value) || /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(value));
const profile = z.object({ name: z.string().trim().min(1).max(120), introduction: z.string().trim().max(2000), contact: z.string().trim().max(500), shippingPolicy: z.string().trim().max(2000), returnPolicy: z.string().trim().max(2000), logo: localImage, banner: localImage });

@Controller("shops")
export class ShopAuthorityController {
  constructor(@Inject(Database) private readonly database: Database) {}

  @Get("operations")
  async operations(@Req() req:Request){
    const user=actor(req,["seller"]);
    const orders=await this.database.pool.query("SELECT id,item,placed_at,completed,due_at,due_at<now() AND NOT completed AS overdue FROM demo_shop_orders WHERE seller_id=$1 ORDER BY placed_at DESC",[user.id]);
    return {limits,orders:orders.rows};
  }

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
    validatePolicy(input.data);
    const result = await this.database.pool.query("UPDATE shop_profiles SET draft=$1,revision=revision+1,updated_at=now() WHERE seller_id=$2 AND revision=$3 RETURNING *", [JSON.stringify(input.data), user.id, input.revision]);
    if (!result.rowCount) throw new ConflictException("The shop profile changed; reload before saving");
    return result.rows[0];
  }

  @Post("profile/submit")
  async submit(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const input = parse(z.object({ revision: z.number().int().positive() }), body);
    validatePolicy((await this.profile(req)).draft);
    const result = await this.database.pool.query("UPDATE shop_profiles SET pending=draft,pending_revision=revision,decision_reason=NULL,updated_at=now() WHERE seller_id=$1 AND revision=$2 AND pending IS NULL RETURNING *", [user.id, input.revision]);
    if (!result.rowCount) throw new ConflictException("The profile changed or is already under review");
    return result.rows[0];
  }

  @Post(":sellerId/profile/decision")
  async decideProfile(@Req() req: Request, @Param("sellerId") sellerId: string, @Body() body: unknown) {
    actor(req, ["reviewer"]);
    const input = parse(z.object({ revision:z.number().int().positive(), action: z.enum(["approved", "rejected"]), reason: z.string().trim().max(2000).default("") }), body);
    if (input.action === "rejected" && !input.reason) throw new ConflictException("A reason is required");
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      if(input.action==="approved"){
        const pending=(await client.query("SELECT pending FROM shop_profiles WHERE seller_id=$1 FOR UPDATE",[sellerId])).rows[0]?.pending;
        if(pending)validatePolicy(pending);
      }
      const result = await client.query("UPDATE shop_profiles SET published=CASE WHEN $1='approved' THEN pending ELSE published END,pending=NULL,pending_revision=NULL,decision_reason=$2,updated_at=now() WHERE seller_id=$3 AND pending_revision=$4 AND pending IS NOT NULL RETURNING *", [input.action, input.reason || null, sellerId,input.revision]);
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
