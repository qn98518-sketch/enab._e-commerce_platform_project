import "reflect-metadata";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import {
  Body,
  Controller,
  Get,
  Module,
  Put,
  Req,
  Res,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { Request, Response, NextFunction } from "express";
import { Pool } from "pg";
import { z } from "zod";

const testing = process.argv.includes("--test-preview");
const port = testing ? 4312 : 4311;
const host = "127.0.0.1";
const origin = "http://" + host + ":" + port;
const secret = randomBytes(32).toString("hex");
const local = parseEnv(readFileSync(join(__dirname, "../.env"), "utf8"));
if (!local.PG_PASSWORD) throw Error("Missing apps/api/.env PG_PASSWORD");
const db = new Pool({
  host,
  port: 55432,
  user: "enab_owner",
  database: "enab_local",
  options: testing
    ? "-c search_path=admin_preview_test"
    : "-c search_path=admin_preview",
  password: local.PG_PASSWORD,
  ssl: false,
  max: 3,
});
const portal = readFileSync(join(__dirname, "portal.html"), "utf8");
const sync = readFileSync(join(__dirname, "sync.js"), "utf8");
const requestSchema = z
  .object({
    revision: z.number().int().nonnegative(),
    data: z
      .object({
        records: z.record(z.string(), z.array(z.array(z.unknown()))),
        role: z.string(),
        signedIn: z.boolean(),
        audit: z.array(z.unknown()),
      })
      .passthrough(),
  })
  .strict();

function authorize(req: Request) {
  if (!req.headers.cookie?.split("; ").includes("enab_local_admin=" + secret))
    throw new UnauthorizedException();
}

@Controller()
class LocalPortal {
  @Get("open/:token")
  open(@Req() req: Request, @Res() res: Response) {
    if (req.params.token !== secret) throw new UnauthorizedException();
    res.cookie("enab_local_admin", secret, {
      httpOnly: true,
      sameSite: "strict",
    });
    res.redirect("/");
  }

  @Get()
  async index(@Req() req: Request, @Res() res: Response) {
    authorize(req);
    const result = await db.query(
      "SELECT revision, data FROM workspace WHERE id=1",
    );
    const initial = JSON.stringify(result.rows[0]).replaceAll("<", "\\u003c");
    const nonce = randomBytes(24).toString("base64");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'nonce-" +
        nonce +
        "'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
    );
    res.type("html").send(
      portal
        .replace(
          "<script>",
          () =>
            '<script nonce="' + nonce + '">const workspace=' + initial + ";\n",
        )
        .replace(
          /^let state=fresh\(\);.*$/m,
          () => "let state=workspace.data??fresh();",
        )
        .replace(/^const persist=.*$/m, () => sync),
    );
  }

  @Put("workspace")
  async save(@Req() req: Request, @Body() body: unknown) {
    authorize(req);
    if (req.headers.origin !== origin) throw new UnauthorizedException();
    const input = requestSchema.safeParse(body);
    if (!input.success) throw new BadRequestException();
    const { revision, data } = input.data;
    const result = await db.query(
      `WITH prior AS (
          SELECT data FROM workspace WHERE id=1 AND revision=$2 FOR UPDATE
        ), saved AS (
          UPDATE workspace w SET revision=revision+1, data=$1::jsonb
          FROM prior WHERE w.id=1 AND w.revision=$2
          RETURNING w.revision, w.data, prior.data AS old
        )
        INSERT INTO history(revision, changed_screens)
        SELECT revision, ARRAY(
          SELECT key FROM jsonb_object_keys((COALESCE(old->'records','{}') || (data->'records'))) AS key
          WHERE old->'records'->key IS DISTINCT FROM data->'records'->key ORDER BY key
        ) FROM saved RETURNING revision`,
      [JSON.stringify(data), revision],
    );
    if (!result.rowCount) throw new ConflictException();
    return result.rows[0];
  }
}

@Module({ controllers: [LocalPortal] })
class PreviewModule {}

async function start() {
  await db.query(`CREATE SCHEMA IF NOT EXISTS ${testing ? "admin_preview_test" : "admin_preview"};
    CREATE TABLE IF NOT EXISTS workspace(
      id int PRIMARY KEY CHECK(id=1), revision int NOT NULL DEFAULT 0, data jsonb
    );
    CREATE TABLE IF NOT EXISTS history(
      revision int PRIMARY KEY, changed_screens text[] NOT NULL,
      saved_at timestamptz NOT NULL DEFAULT now()
    );
    INSERT INTO workspace(id) VALUES(1) ON CONFLICT DO NOTHING`);
  if (testing)
    await db.query(
      "TRUNCATE admin_preview_test.history; UPDATE admin_preview_test.workspace SET revision=0, data=NULL WHERE id=1",
    );
  const app = await NestFactory.create<NestExpressApplication>(PreviewModule, {
    logger: false,
  });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.headers.host !== host + ":" + port) return res.sendStatus(403);
    res.set({
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
    });
    next();
  });
  app.useBodyParser("json", { limit: "3mb" });
  await app.listen(port, host);
  console.log(origin + "/open/" + secret);
}
void start();
