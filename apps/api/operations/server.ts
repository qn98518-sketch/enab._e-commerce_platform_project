import "reflect-metadata";
import { randomBytes, createHash, randomUUID } from "node:crypto";
import { parseEnv } from "node:util";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Pool } from "pg";
import { NestFactory } from "@nestjs/core";
import {
  Module,
  Controller,
  Get,
  Post,
  Headers,
  Param,
  Body,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { z } from "zod";
import { publish } from "./catalog";
import { receive, business } from "./channels";
import { registration } from "./academy";
import { moderate } from "./community";
import spec from "./spec.json";
import { read, system, sources } from "./sources";
const password = parseEnv(
  readFileSync(join(__dirname, "../.env"), "utf8"),
).PG_PASSWORD;
if (!password) throw Error("PG_PASSWORD required");

const db = new Pool({
  host: "127.0.0.1",
  port: 55432,
  user: "enab_owner",
  password,
  database:
    process.env.OPS_TEST_DATABASE?.match(/^ops_test_[a-f0-9]{16}$/)?.[0] ||
    "enab_local",
  ssl: false,
  max: 6,
});
const secret = () => randomBytes(32).toString("hex");
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const intake = secret();
const keys = new Map(spec.groups.map((g) => [secret(), g.role]));
type Screen = (typeof spec.screens)[number];
function can(s: Screen, role: string, kind: string) {
  return (s.permissions as Record<string, string[]>)[role]?.includes(kind);
}
function screen(id: string, role: string) {
  const s = spec.screens.find((x) => x.id === id);
  if (!s || !can(s, role, "view")) throw new ForbiddenException();
  return s;
}
const audit =
  "INSERT INTO admin_ops.audit(actor,target,action,reason,result,access) VALUES($1,$2,$3,$4,$5,$6)";
async function auth(header = ""): Promise<string> {
  const user = (
    await db.query(
      "SELECT actor FROM admin_ops.sessions WHERE digest=$1 AND expires>now()",
      [hash(header)],
    )
  ).rows[0];
  if (!user) throw new UnauthorizedException();
  return user.actor;
}
const command = z
  .object({
    id: z.string().uuid().optional(),
    revision: z.number().int().nonnegative(),
    action: z.string().max(80),
    fields: z.array(z.string().trim().min(1).max(1200)).optional(),
    reason: z.string().trim().min(1).max(500),
  })
  .strict();
@Controller()
class Operations {
  @Post("events") async events(
    @Headers("authorization") h: string,
    @Body() body: unknown,
  ) {
    if (h !== "Bearer " + intake) throw new UnauthorizedException();
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      const id = await receive(client, body);
      await client.query(audit, ["channel", id, "receive", "", "OK", false]);
      await client.query("COMMIT");
      return { id };
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }
  @Post("login") async login(@Body() body: unknown) {
    const input = z
      .object({ key: z.string().length(64) })
      .strict()
      .safeParse(body);
    const role = input.success && keys.get(input.data.key);
    if (!role) throw new UnauthorizedException();
    const token = secret();
    await db.query(
      "INSERT INTO admin_ops.sessions(actor,digest,expires) VALUES($1,$2,now()+interval '1 hour')",
      [role, hash("Bearer " + token)],
    );
    await db.query(audit, [role, "portal", "login", "", "OK", true]);
    return { token };
  }
  @Post("logout") async logout(@Headers("authorization") h: string) {
    const role = await auth(h);
    await db.query(
      "UPDATE admin_ops.sessions SET expires=now() WHERE digest=$1",
      [hash(h)],
    );
    await db.query(audit, [role, "portal", "logout", "", "OK", true]);
    return { ok: true };
  }
  @Get("workspace") async workspace(@Headers("authorization") h: string) {
    const role = await auth(h);
    const screens = await Promise.all(
      spec.screens
        .filter((s) => can(s, role, "view"))
        .map(async (s) => {
          const rows = await read(db, s.id);
          return {
            ...s,
            permissions: undefined,
            create:
              !system.has(s.id) &&
              !Object.hasOwn(sources, s.id) &&
              can(s, role, "edit") &&
              s.create,
            actions: can(s, role, "action")
              ? s.actions.filter(
                  (a) =>
                    !sources[s.id] ||
                    Object.hasOwn(sources[s.id].commands || {}, a.key),
                )
              : [],
            total: rows.length,
            pending: rows.filter((r) =>
              /Chờ|Cần|pending|submitted/i.test(r.values.at(-1) || ""),
            ).length,
          };
        }),
    );
    return {
      role,
      screens,
      groups: spec.groups.filter((g) => screens.some((s) => s.group === g.id)),
    };
  }
  @Get("rows/:id") async rows(
    @Headers("authorization") h: string,
    @Param("id") id: string,
  ) {
    screen(id, await auth(h));
    return read(db, id);
  }
  @Post("rows/:id") async write(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const role = await auth(h),
      s = screen(id, role);
    if (system.has(id)) throw new ForbiddenException();
    const input = command.safeParse(body);
    if (!input.success) throw new BadRequestException();
    const { action, fields, reason, revision } = input.data;
    const key = input.data.id || randomUUID();
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      let cells: string[];
      if (sources[id]) {
        const commands = sources[id].commands;
        if (
          !commands ||
          !Object.hasOwn(commands, action) ||
          !can(s, role, "action") ||
          !input.data.id ||
          fields
        )
          throw new ForbiddenException();
        const sql = commands[action];
        const args = [key, String(revision)];
        if (sql.includes("$3")) args.push(reason);
        if (sql.includes("$4")) {
          const subject = "local-admin:" + role;
          await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
            subject,
          ]);
          const actor =
            (
              await client.query(
                "select id from enab.account where auth_subject=$1 and status='locked'",
                [subject],
              )
            ).rows[0] ||
            (
              await client.query(
                "insert into enab.account(auth_subject,email,display_name,status) values($1,$2,$3,'locked') returning id",
                [subject, role + "@admin.invalid", "Admin " + role],
              )
            ).rows[0];
          args.push(actor.id);
        }
        if (id === "orders")
          await client.query("SET LOCAL enab.event_source='backend'");
        const result = await client.query(sql, args);
        if (result.rowCount !== 1) throw new ConflictException();
        if (id === "seller-app" && action === "approve") {
          const applicant = result.rows[0];
          await client.query(
            "INSERT INTO enab.shop(owner_id,application_id,name,status,published_at) VALUES($1,$2,$3,'active',now())",
            [applicant.applicant_id, key, applicant.legal_name],
          );
        }
        cells = [s.actions.find((a) => a.key === action)?.next || action];
      } else if (action === "create") {
        if (!s.create || !can(s, role, "edit")) throw new ForbiddenException();
        if (
          input.data.id ||
          revision !== 0 ||
          !fields ||
          fields.length !== s.labels.length - 2
        )
          throw new BadRequestException();
        const status = s.actions.find((a) => a.from.includes("Bản nháp"))
          ? "Bản nháp"
          : s.actions[0]?.from[0] || "Bản nháp";
        cells = [key, ...fields, status];
        await client.query(
          "INSERT INTO admin_ops.records(id,screen,cells) VALUES($1,$2,$3)",
          [key, id, cells],
        );
      } else {
        if (!can(s, role, "action")) throw new ForbiddenException();
        const old = (
          await client.query(
            "SELECT cells FROM admin_ops.records WHERE screen=$1 AND id=$2 AND revision=$3 FOR UPDATE",
            [id, key, revision],
          )
        ).rows[0];
        if (!old) throw new ConflictException();
        cells = old.cells;
        const change = s.actions.find(
          (a) => a.key === action && a.from.includes(cells[cells.length - 1]),
        );
        if (!change?.next || fields) throw new BadRequestException();
        cells[cells.length - 1] = change.next;
        await publish(client, id, action, cells);
        await business(client, id, action, cells, reason);
        await moderate(client, id, action, cells);
        if (id === "event-regs") await registration(client, action, cells);
        await client.query(
          "UPDATE admin_ops.records SET cells=$1,revision=revision+1,updated=now() WHERE id=$2",
          [cells, key],
        );
      }
      await client.query(audit, [
        role,
        id + "/" + key,
        action,
        reason,
        cells.at(-1),
        false,
      ]);
      await client.query("COMMIT");
      return { id: key };
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }
}
@Module({ controllers: [Operations] })
class App {}
async function start() {
  await db.query(`CREATE SCHEMA IF NOT EXISTS admin_ops;
 CREATE TABLE IF NOT EXISTS admin_ops.assistance(id uuid primary key,status text not null,version int not null);
 CREATE TABLE IF NOT EXISTS admin_ops.sessions(id bigserial primary key,actor text not null,digest text unique not null,expires timestamptz not null);
 CREATE TABLE IF NOT EXISTS admin_ops.records(id uuid primary key,screen text not null,cells text[] not null,revision int not null default 1,updated timestamptz default now());
 CREATE TABLE IF NOT EXISTS admin_ops.audit(id bigserial primary key,at timestamptz default now(),actor text,target text,action text,reason text,result text,access boolean);
 CREATE INDEX IF NOT EXISTS ops_screen ON admin_ops.records(screen,updated);`);
  const app = await NestFactory.create(App, { logger: ["error"] });
  await app.listen(4313, "127.0.0.1");
  console.log("channel " + intake);
  for (const [key, role] of keys) console.log(role + " " + key);
}
void start();
