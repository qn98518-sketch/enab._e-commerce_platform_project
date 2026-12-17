import { Body, Controller, Get, Inject, Param, Patch, Post, Req, Res, BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { Request, Response } from "express";
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { Database } from "../database/database";
import { actor } from "../auth/demo";
import { parse } from "../common/validation";

import {application,details,binding,checkSubmission} from "./registration";
const revision = z.number().int().positive();
const decision = z.object({ revision, action: z.enum(["approved", "rejected", "needs_info"]), reason: z.string().trim().max(2000).default("") });

@Controller("seller-applications")
export class SellersController {
  constructor(@Inject(Database) private readonly database: Database) {}

  @Get()
  async list(@Req() req: Request) {
    const user = actor(req, ["seller", "reviewer"]);
    const result = user.role === "reviewer"
      ? await this.database.pool.query("SELECT * FROM seller_applications ORDER BY updated_at DESC")
      : await this.database.pool.query("SELECT * FROM seller_applications WHERE seller_id = $1 ORDER BY updated_at DESC", [user.id]);
    return result.rows;
  }

  @Post()
  async create(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const data = parse(application, body);
    const id = randomUUID();
    const result = await this.database.pool.query(
      "INSERT INTO seller_applications (id, seller_id, seller_type, details, status) VALUES ($1,$2,$3,$4,'draft') RETURNING *",
      [id, user.id, data.sellerType, JSON.stringify(details(data))],
    );
    return result.rows[0];
  }

  private async accessibleApplication(req: Request, id: string) {
    const user = actor(req, ["seller", "reviewer"]);
    const result = user.role === "reviewer"
      ? await this.database.pool.query("SELECT * FROM seller_applications WHERE id=$1", [id])
      : await this.database.pool.query("SELECT * FROM seller_applications WHERE id=$1 AND seller_id=$2", [id, user.id]);
    if (!result.rowCount) throw new NotFoundException();
    return { user, application: result.rows[0] };
  }

  private evidenceKey() {
    const value = process.env.ENAB_DEMO_EVIDENCE_KEY;
    const key = value ? Buffer.from(value, "base64") : Buffer.alloc(0);
    if (key.length !== 32) throw new ServiceUnavailableException("A local evidence encryption key must be configured");
    return key;
  }

  @Get(":id/evidence")
  async evidence(@Req() req: Request, @Param("id") id: string) {
    const {application:row}=await this.accessibleApplication(req,id);
    return (await this.database.pool.query("SELECT id,filename,content_type,created_at,purpose,binding FROM seller_application_evidence WHERE application_id=$1 ORDER BY created_at,id", [id])).rows.map(({binding:hash,...file})=>({...file,current:hash===binding(row)}));
  }

  @Get(":id/events")
  async events(@Req() req: Request, @Param("id") id: string) {
    await this.accessibleApplication(req, id);
    return (await this.database.pool.query("SELECT id,kind,details,created_at FROM seller_application_events WHERE application_id=$1 ORDER BY created_at,id", [id])).rows;
  }

  @Post(":id/evidence")
  async uploadEvidence(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) {
    const { user, application: record } = await this.accessibleApplication(req, id);
    if (user.role !== "seller" || !["draft", "needs_info", "rejected"].includes(record.status)) throw new ConflictException("Evidence cannot be changed in this status");
    const data = parse(z.object({ revision, purpose:z.enum(["identity","authority","priority"]).default("identity"), filename: z.string().trim().min(1).max(200), content: z.string().max(7_000_000) }), body);
    const match = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data.content);
    if (!match) throw new BadRequestException("Choose a JPEG, PNG, WebP or PDF file");
    const bytes = Buffer.from(match[2], "base64");
    const valid = (match[1] === "image/jpeg" && bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) ||
      (match[1] === "image/png" && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) ||
      (match[1] === "image/webp" && bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP") ||
      (match[1] === "application/pdf" && bytes.subarray(0, 5).toString() === "%PDF-");
    if (!valid || bytes.length > 5_000_000) throw new BadRequestException("Invalid file or file exceeds 5 MB");
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.evidenceKey(), nonce);
    const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]);
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const locked = await client.query("SELECT * FROM seller_applications WHERE id=$1 AND seller_id=$2 FOR UPDATE", [id, user.id]);
      if (!locked.rowCount || locked.rows[0].revision!==data.revision || !["draft", "needs_info", "rejected"].includes(locked.rows[0].status)) throw new ConflictException("Evidence cannot be changed in this status");
      const result = await client.query("INSERT INTO seller_application_evidence (id,application_id,uploaded_by,filename,content_type,ciphertext,nonce,auth_tag,purpose,binding) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id,filename,content_type,created_at", [randomUUID(), id, user.id, data.filename.replace(/[\x00-\x1f\x7f/\\]/g, "_"), match[1], ciphertext, nonce, cipher.getAuthTag(),data.purpose,binding(locked.rows[0])]);
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
  }

  @Get(":id/evidence/:evidenceId")
  async downloadEvidence(@Req() req: Request, @Param("id") id: string, @Param("evidenceId") evidenceId: string, @Res() response: Response) {
    await this.accessibleApplication(req, id);
    const result = await this.database.pool.query("SELECT content_type,ciphertext,nonce,auth_tag FROM seller_application_evidence WHERE id=$1 AND application_id=$2", [evidenceId, id]);
    if (!result.rowCount) throw new NotFoundException();
    const item = result.rows[0];
    const decipher = createDecipheriv("aes-256-gcm", this.evidenceKey(), item.nonce);
    decipher.setAuthTag(item.auth_tag);
    const bytes = Buffer.concat([decipher.update(item.ciphertext), decipher.final()]);
    response.setHeader("Content-Type", item.content_type);
    response.setHeader("Content-Disposition", "attachment");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cache-Control", "no-store");
    response.send(bytes);
  }

  @Patch(":id")
  async update(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const data = parse(application.extend({ revision: z.number().int().positive() }), body);
    const result = await this.database.pool.query(
      "UPDATE seller_applications SET seller_type=$1, details=$2, priority_status=NULL,priority_reason=NULL, status=CASE WHEN status='rejected' THEN 'draft' ELSE status END, revision=revision+1, updated_at=now() WHERE id=$3 AND seller_id=$4 AND revision=$5 AND status IN ('draft','needs_info','rejected') RETURNING *",
      [data.sellerType, JSON.stringify(details(data)), id, user.id, data.revision],
    );
    if (!result.rowCount) throw new ConflictException("Application changed or cannot be edited");
    return result.rows[0];
  }

  @Post(":id/submit")
  async submit(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const data = parse(z.object({ revision: z.number().int().positive() }), body);
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const record=(await client.query("SELECT * FROM seller_applications WHERE id=$1 AND seller_id=$2 AND revision=$3 FOR UPDATE",[id,user.id,data.revision])).rows[0];
      if(!record || !["draft","needs_info","rejected"].includes(record.status)) throw new ConflictException("Hồ sơ đã thay đổi.");
      const evidenceIds=await checkSubmission(client,record);
      const result = await client.query(
        "UPDATE seller_applications SET status='pending',decision_reason=NULL,priority_status=$4,priority_reason=NULL, revision=revision+1, updated_at=now() WHERE id=$1 AND seller_id=$2 AND revision=$3 AND status IN ('draft','needs_info','rejected') RETURNING *",
        [id, user.id, data.revision,record.details.priority?"pending":null],
      );
      if (!result.rowCount) throw new ConflictException("Application changed or cannot be submitted");
      await client.query("INSERT INTO seller_application_events (id,application_id,actor_id,kind,details) VALUES ($1,$2,$3,'submitted',$4)", [randomUUID(), id, user.id, JSON.stringify({...result.rows[0],evidenceIds,previousRevision:record.revision})]);
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
  }

  @Post(":id/decision")
  async decide(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) {
    const user = actor(req, ["reviewer"]);
    const data = parse(decision, body);
    if (data.action !== "approved" && !data.reason) throw new BadRequestException("A reason is required");
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      if(data.action==="approved"){
       const row=(await client.query("SELECT * FROM seller_applications WHERE id=$1 FOR UPDATE",[id])).rows[0];
       if(!row) throw new NotFoundException();
       await checkSubmission(client,row);
      }
      const result = await client.query("UPDATE seller_applications SET status=$1,decision_reason=$2,revision=revision+1,updated_at=now() WHERE id=$3 AND revision=$4 AND status IN ('pending','appealed') RETURNING *", [data.action, data.reason || null, id,data.revision]);
      if (!result.rowCount) throw new ConflictException("Application is not awaiting review");
      await client.query("INSERT INTO seller_application_events (id,application_id,actor_id,kind,details) VALUES ($1,$2,$3,$4,$5)", [randomUUID(), id, user.id, data.action, JSON.stringify({ reason: data.reason })]);
      await client.query("INSERT INTO notifications (id,user_id,title,target) VALUES ($1,$2,$3,$4)", [randomUUID(), result.rows[0].seller_id, "Hồ sơ người bán có kết quả mới", "/review?focus=application-"+result.rows[0].id]);
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
  }

  @Post(":id/priority")
 async priority(@Req() req:Request,@Param("id") id:string,@Body() body:unknown){
 const user=actor(req,["reviewer"]);
 const data=parse(z.object({revision,action:z.enum(["approved","rejected"]),reason:z.string().trim().min(1).max(500)}),body);
 const db=await this.database.pool.connect();
 try{
 await db.query("BEGIN");
 const result=await db.query("UPDATE seller_applications SET priority_status=$1,priority_reason=$2 WHERE id=$3 AND revision=$4 AND priority_status='pending' AND status IN ('pending','approved','appealed') RETURNING *",[data.action,data.reason,id,data.revision]);
 if(!result.rowCount)throw new ConflictException("Không có yêu cầu ưu tiên đang chờ.");
 await db.query("INSERT INTO seller_application_events(id,application_id,actor_id,kind,details) VALUES ($1,$2,$3,$4,$5)",[randomUUID(),id,user.id,"priority_"+data.action,JSON.stringify(data)]);
 await db.query("COMMIT");return result.rows[0];
 }catch(e){await db.query("ROLLBACK");throw e}finally{db.release()}
 }

  @Post(":id/appeal")
  async appeal(@Req() req: Request, @Param("id") id: string, @Body() body: unknown) {
    const user = actor(req, ["seller"]);
    const data = parse(z.object({ revision, reason: z.string().trim().min(1).max(2000) }), body);
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query("UPDATE seller_applications SET status='appealed',revision=revision+1,updated_at=now() WHERE id=$1 AND seller_id=$2 AND revision=$3 AND status='rejected' RETURNING *", [id, user.id,data.revision]);
      if (!result.rowCount) throw new NotFoundException("Rejected application not found");
      await client.query("INSERT INTO seller_application_events (id,application_id,actor_id,kind,details) VALUES ($1,$2,$3,'appealed',$4)", [randomUUID(), id, user.id, JSON.stringify({...data,previousRevision:result.rows[0].revision-1})]);
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
  }
}
