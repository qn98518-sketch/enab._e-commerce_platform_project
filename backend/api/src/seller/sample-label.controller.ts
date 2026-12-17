import {
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { actor } from "../auth/demo";
import { parse } from "../common/validation";
import { Database } from "../database/database";

// Fictional records and projections only. Never reads or writes catalog claims.
const command = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("consent"),
    scope: z.enum(["shop", "sample-item"]),
    version: z.enum(["v1", "v2"]),
    label: z.literal("Sản xuất mẫu"),
  }),
  z.object({ action: z.literal("withdraw") }),
  z.object({
    action: z.literal("renew"),
    document: z.enum(["sample-A", "sample-B"]),
  }),
  z.object({
    action: z.literal("appeal"),
    reason: z.string().trim().min(1).max(500),
  }),
  z.object({ action: z.enum(["approve", "deny", "expire", "revoke"]) }),
]);
@Controller("label-sample")
export class SampleLabelController {
  constructor(@Inject(Database) private db: Database) {}
  @Get()
  async read(@Req() req: Request) {
    actor(req, ["seller", "reviewer"]);
    const row = (
      await this.db.pool.query(
        "SELECT *, approved AND consent AND expires_at>now() AS visible FROM demo_label_exercise WHERE id=1",
      )
    ).rows[0];
    return row;
  }
  @Post()
  async change(@Req() req: Request, @Body() body: unknown) {
    const data = parse(command, body);
    const user = actor(
      req,
      ["approve", "deny", "expire", "revoke"].includes(data.action)
        ? ["reviewer"]
        : ["seller"],
    );
    const db = await this.db.pool.connect();
    try {
      await db.query("BEGIN");
      const row = (
        await db.query(
          "SELECT * FROM demo_label_exercise WHERE id=1 FOR UPDATE",
        )
      ).rows[0];
      const conflict = () =>
        new ConflictException(
          "Thao tác không phù hợp với trạng thái hiện tại.",
        );
      switch (data.action) {
        case "consent":
          if (row.scope !== data.scope || row.version !== data.version) {
            row.approved = false;
            row.pending = false;
          }
          row.scope = data.scope;
          row.version = data.version;
          row.consent = true;
          break;
        case "withdraw":
          row.consent = false;
          row.approved = false;
          row.pending = false;
          break;
        case "renew":
          if (!row.consent || row.pending || row.document === data.document)
            throw conflict();
          row.document = data.document;
          row.pending = true;
          break;
        case "appeal":
          if (
            !row.consent ||
            row.pending ||
            !row.document ||
            (row.approved && row.expires_at > new Date())
          )
            throw conflict();
          row.pending = true;
          break;
        case "approve":
        case "deny":
          if (!row.pending || !row.consent) throw conflict();
          row.pending = false;
          row.approved = data.action === "approve";
          if (row.approved)
            row.expires_at = new Date(Date.now() + 86400000 * 30);
          break;
        case "expire":
        case "revoke":
          if (!row.approved) throw conflict();
          if (data.action === "expire") row.expires_at = new Date(0);
          else row.approved = false;
          break;
      }
      row.history.push({
        ...data,
        scope: row.scope,
        version: row.version,
        label: "Sản xuất mẫu",
        actor: user.id,
        at: new Date().toISOString(),
      });
      await db.query(
        "UPDATE demo_label_exercise SET scope=$1,version=$2,consent=$3,document=$4,pending=$5,approved=$6,expires_at=$7,history=$8 WHERE id=1",
        [
          row.scope,
          row.version,
          row.consent,
          row.document,
          row.pending,
          row.approved,
          row.expires_at,
          JSON.stringify(row.history),
        ],
      );
      await db.query("COMMIT");
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
    return this.read(req);
  }
}
