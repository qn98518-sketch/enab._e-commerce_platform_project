import { Body, ConflictException, Controller, Get, Inject, Param, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { Database } from "../database/database";
import { actor } from "../auth/demo";
import { parse } from "../common/validation";

@Controller("categories")
export class CategoriesController {
  constructor(@Inject(Database) private readonly database: Database) {}
  @Get()
  async list() { return (await this.database.pool.query("SELECT * FROM category_rules ORDER BY name")).rows; }
  @Put(":name")
  async update(@Req() req: Request, @Param("name") name: string, @Body() body: unknown) {
    actor(req, ["reviewer"]);
    const data = parse(z.object({ revision: z.number().int().positive(), attributes: z.array(z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), label: z.string().trim().min(1).max(100), required: z.boolean() })).max(20).refine((items) => new Set(items.map((item) => item.key)).size === items.length), originEvidenceRequired: z.boolean() }), body);
    const result = await this.database.pool.query("UPDATE category_rules SET attributes=$1,origin_evidence_required=$2,revision=revision+1 WHERE name=$3 AND revision=$4 RETURNING *", [JSON.stringify(data.attributes), data.originEvidenceRequired, name, data.revision]);
    if (!result.rowCount) throw new ConflictException("Category rules changed or do not exist");
    return result.rows[0];
  }
}
