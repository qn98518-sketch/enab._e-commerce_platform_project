import {
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request } from "express";
import { z } from "zod";
import { Database } from "../database/database";
import { actor } from "../auth/demo";
import { parse } from "../common/validation";

@Controller("policies")
export class PoliciesController {
  constructor(@Inject(Database) private readonly database: Database) {}

  @Get()
  async current() {
    return (
      await this.database.pool.query(
        "SELECT DISTINCT ON (policy_key) id,policy_key,title,body,version,owner,effective_at FROM policy_versions WHERE status='approved' AND effective_at<=now() ORDER BY policy_key,effective_at DESC,id DESC",
      )
    ).rows;
  }

  @Get("drafts")
  async drafts(@Req() req: Request) {
    actor(req, ["policy-owner"]);
    return (
      await this.database.pool.query(
        "SELECT * FROM policy_versions ORDER BY effective_at DESC, id DESC",
      )
    ).rows;
  }

  @Post("drafts")
  async createDraft(@Req() req: Request, @Body() body: unknown) {
    actor(req, ["policy-owner"]);
    const input = parse(
      z.object({
        policyKey: z.enum([
          "purchase",
          "shipping",
          "returns",
          "protection",
          "terms",
          "privacy",
          "accessibility",
        ]),
        title: z.string().trim().min(1).max(200),
        body: z.string().trim().min(1).max(30000),
        version: z.string().trim().min(1).max(100),
        owner: z.string().trim().min(1).max(200),
        effectiveAt: z.string().datetime({ offset: true }),
      }),
      body,
    );
    try {
      return (
        await this.database.pool.query(
          "INSERT INTO policy_versions (id,policy_key,title,body,version,owner,effective_at,status) VALUES ($1,$2,$3,$4,$5,$6,$7,'draft') RETURNING *",
          [
            randomUUID(),
            input.policyKey,
            input.title,
            input.body,
            input.version,
            input.owner,
            input.effectiveAt,
          ],
        )
      ).rows[0];
    } catch (error) {
      if ((error as { code?: string }).code === "23505")
        throw new ConflictException("Policy version already exists");
      throw error;
    }
  }

  @Post(":id/approve")
  async approve(@Req() req: Request, @Param("id") id: string) {
    actor(req, ["policy-owner"]);
    const result = await this.database.pool.query(
      "UPDATE policy_versions SET status='approved' WHERE id=$1 AND status='draft' RETURNING *",
      [id],
    );
    if (!result.rowCount)
      throw new ConflictException("Policy is not awaiting approval");
    return result.rows[0];
  }

  @Get("acceptances")
  async acceptances(@Req() req: Request) {
    const user = actor(req);
    return (
      await this.database.pool.query(
        "SELECT policy_version_id,accepted_at FROM policy_acceptances WHERE user_id=$1",
        [user.id],
      )
    ).rows;
  }

  @Post("acceptances")
  async accept(@Req() req: Request, @Body() body: unknown) {
    const user = actor(req);
    const data = parse(
      z.object({ policyVersionIds: z.array(z.string().min(1)).min(1).max(20) }),
      body,
    );
    const current = await this.current();
    const ids = new Set(current.map((p) => p.id));
    if (data.policyVersionIds.some((id) => !ids.has(id)))
      throw new ConflictException(
        "A policy has changed; review the current version",
      );
    const client = await this.database.pool.connect();
    try {
      await client.query("BEGIN");
      for (const id of new Set(data.policyVersionIds)) {
        await client.query(
          "INSERT INTO policy_acceptances (user_id,policy_version_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
          [user.id, id],
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return { accepted: [...new Set(data.policyVersionIds)] };
  }
}
