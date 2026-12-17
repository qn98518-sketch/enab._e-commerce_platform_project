import { BadRequestException, Body, ConflictException, Controller, Get, Inject, NotFoundException, Param, Patch, Post, Req, Res, ServiceUnavailableException } from "@nestjs/common";
import type { Request, Response } from "express";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { Database } from "../database/database";
import { actor } from "../auth/demo";
import { parse } from "../common/validation";

const draftData = z.object({
  name: z.string().max(200).default(""), category: z.string().max(100).default(""),
  description: z.string().max(10000).default(""), image: z.string().max(2048).default(""),
  alt: z.string().max(500).default(""), origin: z.string().trim().max(300).optional(), sku: z.string().trim().max(100).default(""),
  price: z.number().int().nonnegative().default(0), stock: z.number().int().nonnegative().default(0),
  madeToOrderCapacity: z.number().int().nonnegative().default(0),
  attributes: z.record(z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), z.string().max(500)).default({}),
  originEvidenceIds: z.array(z.string().uuid()).max(10).default([]),
});
const readyProduct = draftData.extend({
  name: z.string().trim().min(1).max(200), category: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(10000), image: z.string().trim().min(1).max(2048).refine((value) => /^(?:image:[a-zA-Z0-9_-]+|\/(?!\/)[^?#]+\.(?:jpe?g|png|webp))$/i.test(value), "Upload an image instead of embedding it"),
  alt: z.string().trim().min(1).max(500), sku: z.string().trim().min(1).max(100),
  price: z.number().int().min(1000),
});

@Controller()
export class ProductsController {
  constructor(@Inject(Database) private readonly database: Database) {}

  @Get("products")
  async publicProducts() {
    const result = await this.database.pool.query("SELECT p.draft_id, p.product FROM published_products p JOIN seller_shop_authority s ON s.seller_id=p.seller_id WHERE p.active=true AND s.status='active' ORDER BY p.updated_at DESC");
    return result.rows.map((row) => { const { originEvidenceIds: _privateEvidence, categoryRule, ...product } = row.product; const attributeLabels = Object.fromEntries((categoryRule?.attributes || []).map((field: { key: string; label: string }) => [field.key, field.label])); return { id: row.draft_id, ...product, attributeLabels, image: product.image.startsWith("image:") ? `http://127.0.0.1:${process.env.PORT || 4000}/api/product-images/${product.image.slice(6)}` : product.image, shop: "Nhà Mây", rating: 0, sold: 0, made: false }; });
  }

  private evidenceKey() {
    const source = process.env.ENAB_DEMO_EVIDENCE_KEY ? Buffer.from(process.env.ENAB_DEMO_EVIDENCE_KEY, "base64") : Buffer.alloc(0);
    if (source.length !== 32) throw new ServiceUnavailableException("A local evidence encryption key must be configured");
    return Buffer.from(hkdfSync("sha256", source, Buffer.alloc(0), Buffer.from("enab-demo-product-origin"), 32));
  }

  @Get("drafts/:id/origin-evidence")
  async originEvidence(@Req() req: Request, @Param("id") id: string) {
    const user = actor(req, ["seller"]);
    const draft = await this.database.pool.query("SELECT id FROM product_drafts WHERE id=$1 AND seller_id=$2", [id, user.id]);
    if (!draft.rowCount) throw new NotFoundException();
    return (await this.database.pool.query("SELECT id,filename,content_type,created_at FROM product_origin_evidence WHERE draft_id=$1 AND seller_id=$2 ORDER BY created_at", [id,user.id])).rows;
  }

  @Post("drafts/:id/origin-evidence")
  async uploadOrigin(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const data = parse(z.object({ filename: z.string().trim().min(1).max(200), content: z.string().max(7_000_000) }), body);
    const match = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data.content);
    if (!match) throw new BadRequestException("Choose a JPEG, PNG, WebP or PDF file");
    const bytes = Buffer.from(match[2], "base64");
    const valid = (match[1] === "image/jpeg" && bytes.subarray(0,3).equals(Buffer.from([255,216,255]))) || (match[1] === "image/png" && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) || (match[1] === "image/webp" && bytes.subarray(0,4).toString() === "RIFF" && bytes.subarray(8,12).toString() === "WEBP") || (match[1] === "application/pdf" && bytes.subarray(0,5).toString() === "%PDF-");
    if (!valid || bytes.length > 5_000_000) throw new BadRequestException("Invalid file or file exceeds 5 MB");
    const nonce = randomBytes(12), cipher = createCipheriv("aes-256-gcm", this.evidenceKey(), nonce);
    const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]);
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const draft = await client.query("SELECT id FROM product_drafts WHERE id=$1 AND seller_id=$2 FOR UPDATE", [id,user.id]);
      if (!draft.rowCount) throw new NotFoundException();
      const result = await client.query("INSERT INTO product_origin_evidence (id,draft_id,seller_id,filename,content_type,ciphertext,nonce,auth_tag) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,filename,content_type,created_at", [randomUUID(),id,user.id,data.filename.replace(/[\x00-\x1f\x7f/\\]/g,"_"),match[1],ciphertext,nonce,cipher.getAuthTag()]);
      await client.query("COMMIT"); return result.rows[0];
    } catch(error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
  }

  @Get("origin-evidence/:id")
  async downloadOrigin(@Req() req: Request, @Param("id") id: string, @Res() response: Response) {
    const user = actor(req, ["seller", "reviewer"]);
    const result = user.role === "seller"
      ? await this.database.pool.query("SELECT * FROM product_origin_evidence WHERE id=$1 AND seller_id=$2", [id,user.id])
      : await this.database.pool.query("SELECT e.* FROM product_origin_evidence e WHERE e.id=$1 AND EXISTS (SELECT 1 FROM product_submissions s WHERE s.draft_id=e.draft_id AND s.snapshot->'originEvidenceIds' ? e.id)", [id]);
    if (!result.rowCount) throw new NotFoundException();
    const item = result.rows[0], decipher = createDecipheriv("aes-256-gcm", this.evidenceKey(), item.nonce);
    decipher.setAuthTag(item.auth_tag);
    const bytes = Buffer.concat([decipher.update(item.ciphertext),decipher.final()]);
    response.setHeader("Content-Type",item.content_type); response.setHeader("Content-Disposition","attachment"); response.setHeader("X-Content-Type-Options","nosniff"); response.setHeader("Cache-Control","no-store"); response.send(bytes);
  }

  @Post("product-images")
  async uploadImage(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const data = parse(z.object({ id: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/).optional(), image: z.string().max(2_800_000) }), body);
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(data.image);
    if (!match) throw new BadRequestException("Choose a JPEG, PNG or WebP image");
    const bytes = Buffer.from(match[2], "base64");
    const valid = (match[1] === "image/jpeg" && bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) ||
      (match[1] === "image/png" && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) ||
      (match[1] === "image/webp" && bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP");
    if (!valid || bytes.length > 2_000_000) throw new BadRequestException("Invalid image or file exceeds 2 MB");
    const id = data.id || randomUUID();
    const inserted = await this.database.pool.query("INSERT INTO product_images (id,seller_id,content_type,bytes) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING RETURNING id", [id, user.id, match[1], bytes]);
    if (!inserted.rowCount) {
      const existing = await this.database.pool.query("SELECT id FROM product_images WHERE id=$1 AND seller_id=$2 AND content_type=$3 AND bytes=$4", [id, user.id, match[1], bytes]);
      if (!existing.rowCount) throw new ConflictException("Image identifier already used");
    }
    return { image: `image:${id}` };
  }

  @Get("product-images/:id")
  async image(@Param("id") id: string, @Res() response: Response) {
    const result = await this.database.pool.query("SELECT i.bytes,i.content_type FROM product_images i WHERE i.id=$1 AND EXISTS (SELECT 1 FROM published_products p JOIN seller_shop_authority s ON s.seller_id=p.seller_id WHERE p.active=true AND s.status='active' AND p.product->>'image'=$2)", [id, `image:${id}`]);
    if (!result.rowCount) throw new NotFoundException();
    response.setHeader("Content-Type", result.rows[0].content_type);
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cache-Control", "no-store");
    response.send(result.rows[0].bytes);
  }

  @Get("product-images/:id/review")
  async reviewImage(@Req() req: Request, @Param("id") id: string, @Res() response: Response) {
    actor(req, ["reviewer"]);
    const result = await this.database.pool.query("SELECT i.bytes,i.content_type FROM product_images i WHERE i.id=$1 AND EXISTS (SELECT 1 FROM product_submissions s WHERE s.status='pending' AND s.snapshot->>'image'=$2)", [id, `image:${id}`]);
    if (!result.rowCount) throw new NotFoundException();
    response.setHeader("Content-Type", result.rows[0].content_type);
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cache-Control", "no-store");
    response.send(result.rows[0].bytes);
  }

  @Get("product-images/:id/draft")
  async draftImage(@Req() req: Request, @Param("id") id: string, @Res() response: Response) {
    const user = actor(req, ["seller"]);
    const result = await this.database.pool.query("SELECT bytes,content_type FROM product_images WHERE id=$1 AND seller_id=$2", [id, user.id]);
    if (!result.rowCount) throw new NotFoundException();
    response.setHeader("Content-Type", result.rows[0].content_type);
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cache-Control", "no-store");
    response.send(result.rows[0].bytes);
  }

  @Get("drafts")
  async drafts(@Req() req: Request) {
    const user = actor(req, ["seller"]);
    return (await this.database.pool.query("SELECT * FROM product_drafts WHERE seller_id=$1 ORDER BY updated_at DESC", [user.id])).rows;
  }

  @Get("seller/products")
  async sellerProducts(@Req() req: Request) {
    const user = actor(req, ["seller"]);
    return (await this.database.pool.query("SELECT draft_id,product,active,updated_at FROM published_products WHERE seller_id=$1 ORDER BY updated_at DESC", [user.id])).rows;
  }

  @Post("drafts")
  async createDraft(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const input = parse(draftData.extend({ id: z.string().uuid().optional() }), body);
    const { id = randomUUID(), ...data } = input;
    const inserted = await this.database.pool.query("INSERT INTO product_drafts (id,seller_id,data) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING RETURNING *", [id, user.id, JSON.stringify(data)]);
    if (inserted.rowCount) return inserted.rows[0];
    const existing = await this.database.pool.query("SELECT * FROM product_drafts WHERE id=$1 AND seller_id=$2 AND data=$3::jsonb", [id, user.id, JSON.stringify(data)]);
    if (!existing.rowCount) throw new ConflictException("Draft identifier already used");
    return existing.rows[0];
  }

  // Navigation does not create a new product version or change approval status.
  @Patch("drafts/:id/step")
  async rememberStep(@Req() req:Request,@Param("id") id:string,@Body() body:unknown){
    const user=actor(req,["seller"]);
    const {step,revision}=parse(z.object({step:z.number().int().min(1).max(4),revision:z.number().int().positive()}),body);
    const result=await this.database.pool.query("UPDATE product_drafts SET editor_step=$1 WHERE id=$2 AND seller_id=$3 AND revision=$4 RETURNING editor_step",[step,id,user.id,revision]);
    if(!result.rowCount)throw new ConflictException("The draft changed. Reload and compare before saving.");
    return result.rows[0];
  }

  @Patch("drafts/:id")
  async saveDraft(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const input = parse(z.object({ revision: z.number().int().positive(), step:z.number().int().min(1).max(4).optional(), data: draftData }), body);
    const result = await this.database.pool.query("UPDATE product_drafts SET data=$1,editor_step=coalesce($5,editor_step),revision=revision+1,updated_at=now() WHERE id=$2 AND seller_id=$3 AND revision=$4 RETURNING *", [JSON.stringify(input.data), id, user.id, input.revision,input.step??null]);
    if (!result.rowCount) throw new ConflictException("The draft changed. Reload and compare before saving.");
    return result.rows[0];
  }

  @Post("drafts/:id/submit")
  async submit(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const input = parse(z.object({ revision: z.number().int().positive() }), body);
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query("SELECT * FROM product_drafts WHERE id=$1 AND seller_id=$2 FOR UPDATE", [id, user.id]);
      const draft = result.rows[0];
      if (!draft || draft.revision !== input.revision) throw new ConflictException("The draft changed. Reload before submitting.");
      const seller = await client.query("SELECT id FROM seller_applications WHERE seller_id=$1 AND status='approved' LIMIT 1", [user.id]);
      if (!seller.rowCount) throw new BadRequestException("Seller permission is required before submission");
      const authority = await client.query("SELECT seller_id FROM seller_shop_authority WHERE seller_id=$1 AND status='active' FOR UPDATE", [user.id]);
      if (!authority.rowCount) throw new BadRequestException("The shop is not permitted to sell");
      const previous = await client.query("SELECT * FROM product_submissions WHERE draft_id=$1 AND draft_revision=$2 ORDER BY created_at DESC LIMIT 1", [id, draft.revision]);
      if (previous.rowCount) { await client.query("COMMIT"); return previous.rows[0]; }
      const product = parse(readyProduct, draft.data);
      const ruleResult = await client.query("SELECT * FROM category_rules WHERE name=$1 FOR UPDATE", [product.category]);
      if (!ruleResult.rowCount) throw new BadRequestException("Unknown category");
      const rule = ruleResult.rows[0] as { revision: number; attributes: { key: string; label: string; required: boolean }[]; origin_evidence_required: boolean };
      const allowed = new Set(rule.attributes.map((field) => field.key));
      if (Object.keys(product.attributes).some((key) => !allowed.has(key))) throw new BadRequestException("Unexpected category attribute");
      for (const field of rule.attributes) if (field.required && !product.attributes[field.key]?.trim()) throw new BadRequestException(`Missing category attribute: ${field.label}`);
      if (rule.origin_evidence_required && !product.originEvidenceIds.length) throw new BadRequestException("Origin evidence is required for this category");
      if (new Set(product.originEvidenceIds).size !== product.originEvidenceIds.length) throw new BadRequestException("Duplicate origin evidence");
      for (const evidenceId of product.originEvidenceIds) {
        const evidence = await client.query("SELECT id FROM product_origin_evidence WHERE id=$1 AND draft_id=$2 AND seller_id=$3", [evidenceId,id,user.id]);
        if (!evidence.rowCount) throw new BadRequestException("Origin evidence not found for this draft");
      }
      if (product.image.startsWith("image:")) {
        const image = await client.query("SELECT id FROM product_images WHERE id=$1 AND seller_id=$2", [product.image.slice(6), user.id]);
        if (!image.rowCount) throw new BadRequestException("Image not found");
      }
      const duplicate = await client.query("SELECT id FROM product_drafts WHERE seller_id=$1 AND id<>$2 AND lower(data->>'sku')=lower($3)", [user.id, id, product.sku]);
      if (duplicate.rowCount) throw new BadRequestException("SKU is already used by this shop");
      const live = await client.query("SELECT draft_id FROM published_products WHERE seller_id=$1 AND draft_id<>$2 AND lower(product->>'sku')=lower($3)", [user.id,id,product.sku]);
      const reserved = await client.query("SELECT id FROM product_submissions WHERE seller_id=$1 AND draft_id<>$2 AND status='pending' AND lower(snapshot->>'sku')=lower($3)",[user.id,id,product.sku]);
      if(live.rowCount || reserved.rowCount)throw new BadRequestException("SKU đã được sử dụng trong gian hàng.");
      const pending = await client.query("SELECT * FROM product_submissions WHERE draft_id=$1 AND status='pending'", [id]);
      if (pending.rowCount) {
        if (pending.rows[0].draft_revision === draft.revision) { await client.query("COMMIT"); return pending.rows[0]; }
        throw new ConflictException("This product already has a submission awaiting review");
      }
      const submission = await client.query("INSERT INTO product_submissions (id,draft_id,seller_id,draft_revision,snapshot,status) VALUES ($1,$2,$3,$4,$5,'pending') RETURNING *", [randomUUID(), id, user.id, draft.revision, JSON.stringify({ ...product, categoryRule: rule })]);
      await client.query("COMMIT");
      return submission.rows[0];
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
  }

  @Get("submissions")
  async submissions(@Req() req: Request) {
    const user = actor(req, ["seller", "reviewer"]);
    const result = user.role === "reviewer"
      ? await this.database.pool.query("SELECT * FROM product_submissions ORDER BY created_at DESC")
      : await this.database.pool.query("SELECT * FROM product_submissions WHERE seller_id=$1 ORDER BY created_at DESC", [user.id]);
    return result.rows;
  }

  @Get("submissions/:id/origin-evidence")
  async reviewOriginList(@Req() req: Request, @Param("id") id: string) {
    actor(req, ["reviewer"]);
    return (await this.database.pool.query("SELECT e.id,e.filename,e.content_type,e.created_at FROM product_origin_evidence e JOIN product_submissions s ON s.draft_id=e.draft_id WHERE s.id=$1 AND s.snapshot->'originEvidenceIds' ? e.id ORDER BY e.created_at", [id])).rows;
  }

  @Post("submissions/:id/decision")
  async decision(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) {
    actor(req, ["reviewer"]);
    const input = parse(z.object({ action: z.enum(["approved", "rejected","needs_info"]), reason: z.string().trim().max(2000).default("") }), body);
    if (input.action !== "approved" && !input.reason) throw new BadRequestException("A reason is required");
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query("UPDATE product_submissions SET status=$1, decision_reason=$2,decided_at=now() WHERE id=$3 AND status='pending' RETURNING *", [input.action, input.reason || null, id]);
      if (!result.rowCount) throw new ConflictException("Submission is no longer awaiting review");
      const submission = result.rows[0];
      if (input.action === "approved") {
        const authority = await client.query("SELECT seller_id FROM seller_shop_authority WHERE seller_id=$1 AND status='active' FOR UPDATE", [submission.seller_id]);
        if (!authority.rowCount) throw new ConflictException("The shop is not permitted to sell");
        await client.query("INSERT INTO published_products (draft_id,seller_id,submission_id,product) VALUES ($1,$2,$3,$4) ON CONFLICT (draft_id) DO UPDATE SET submission_id=EXCLUDED.submission_id, product=jsonb_set(EXCLUDED.product, '{stock}', COALESCE(published_products.product->'stock', EXCLUDED.product->'stock')), updated_at=now()", [submission.draft_id, submission.seller_id, submission.id, JSON.stringify(submission.snapshot)]);
      }
      await client.query("INSERT INTO notifications (id,user_id,title,target) VALUES ($1,$2,$3,$4)", [randomUUID(), submission.seller_id, "Sản phẩm đã có kết quả duyệt", "/review?focus=submission-"+submission.id]);
      await client.query("COMMIT");
      return submission;
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
  }

  @Patch("products/:id/stock")
  async stock(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const input = parse(z.object({ stock: z.number().int().nonnegative() }), body);
    const result = await this.database.pool.query("UPDATE published_products SET product=jsonb_set(product,'{stock}',to_jsonb($1::integer)), updated_at=now() WHERE draft_id=$2 AND seller_id=$3 RETURNING *", [input.stock, id, user.id]);
    if (!result.rowCount) throw new ConflictException("Published product not found");
    return result.rows[0];
  }

  @Patch("products/:id/availability")
  async availability(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const input = parse(z.object({ active: z.boolean() }), body);
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const authority = await client.query("SELECT status FROM seller_shop_authority WHERE seller_id=$1 FOR UPDATE", [user.id]);
      if (input.active && authority.rows[0]?.status !== "active") throw new ConflictException("The shop is not permitted to sell");
      const result = await client.query("UPDATE published_products SET active=$1,updated_at=now() WHERE draft_id=$2 AND seller_id=$3 RETURNING draft_id,active,updated_at", [input.active, id, user.id]);
      if (!result.rowCount) throw new ConflictException("Published product not found");
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
  }
}
