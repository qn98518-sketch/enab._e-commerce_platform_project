import { Body, ConflictException, Controller, Get, Inject, Param, Post, Req } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request } from "express";
import { z } from "zod";
import { Database } from "../database/database";
import { actor } from "../auth/demo";
import { parse } from "../common/validation";

@Controller("help")
export class HelpController {
  constructor(@Inject(Database) private readonly database: Database) {}
  @Get("articles")
  async published() { return (await this.database.pool.query("SELECT id,kind,category,title,body,updated_at FROM help_articles WHERE status='published' ORDER BY updated_at DESC")).rows; }
  @Get("admin")
  async all(@Req() req: Request) { actor(req, ["reviewer"]); return (await this.database.pool.query("SELECT * FROM help_articles ORDER BY updated_at DESC")).rows; }
  @Post("admin")
  async create(@Req() req: Request, @Body() body: unknown) {
    actor(req, ["reviewer"]);
    const data = parse(z.object({ kind: z.enum(["faq", "guide"]), category: z.string().trim().min(1).max(100), title: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(10000) }), body);
    return (await this.database.pool.query("INSERT INTO help_articles (id,kind,category,title,body,status) VALUES ($1,$2,$3,$4,$5,'draft') RETURNING *", [randomUUID(), data.kind, data.category, data.title, data.body])).rows[0];
  }
  @Post("admin/:id/publish")
  async publish(@Req() req: Request, @Param("id") id: string) {
    actor(req, ["reviewer"]);
    const result = await this.database.pool.query("UPDATE help_articles SET status='published',updated_at=now() WHERE id=$1 AND status='draft' RETURNING *", [id]);
    if (!result.rowCount) throw new ConflictException("Article is not a draft");
    return result.rows[0];
  }
}
