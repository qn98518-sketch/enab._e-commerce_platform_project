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
import { create, createFields } from "./create";
import { decide, isReview } from "./reviews";
import { dispatch, release } from "./delivery";
import { versionDecision } from "./versions";
import { confirm, needsReceipt, receiveEvidence } from "./receipts";
import spec from "./spec.json";
import { read, system, sources } from "./sources";
const demo = process.env.OPS_DEMO === "1";
const password = demo
  ? process.env.OPS_DEMO_PASSWORD
  : parseEnv(readFileSync(join(__dirname, "../.env"), "utf8")).PG_PASSWORD;
if (demo && (!process.env.OPS_TEST_DATABASE || !process.env.OPS_DEMO_PORT))
  throw Error("Missing disposable database configuration");
if (!password) throw Error("PG_PASSWORD required");

if (
  process.env.OPS_TEST_DATABASE !== undefined &&
  !/^ops_test_[a-f0-9]{16}$/.test(process.env.OPS_TEST_DATABASE)
)
  throw Error("Invalid temporary database");
const db = new Pool({
  host: "127.0.0.1",
  port: demo ? Number(process.env.OPS_DEMO_PORT) : 55432,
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
const proof = secret();
const keys = new Map(spec.groups.map((g) => [secret(), g.role]));
type Screen = (typeof spec.screens)[number];
function special(id: string, action: string) {
  return (
    needsReceipt(id, action) ||
    (id === "cms-versions" &&
      [
        "approve",
        "supplement",
        "reject",
        "publish",
        "restore-version",
      ].includes(action)) ||
    (id === "shipments" &&
      ["handover", "delivered", "failed"].includes(action)) ||
    (id === "physical" && ["reject", "cancel"].includes(action))
  );
}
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
      "SELECT actor FROM admin_ops.sessions WHERE digest=$1 AND expires>now() AND EXISTS(select 1 from admin_ops.roles where active and name=actor) AND (staff_id is null OR EXISTS(select 1 from admin_ops.records where id=staff_id and screen='staff' and cells[5]='Đang hoạt động'))",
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
    review: z.number().int().nonnegative().optional(),
    action: z.string().max(80),
    until: z.iso.date().optional(),
    delta: z
      .number()
      .int()
      .min(-1000000)
      .max(1000000)
      .refine((v) => v !== 0)
      .optional(),
    fields: z.array(z.string().trim().min(1).max(1200)).optional(),
    reason: z.string().trim().min(1).max(500),
  })
  .strict();
@Controller()
class Operations {
  @Post("receipts") async receiveProof(
    @Headers("authorization") h: string,
    @Body() body: unknown,
  ) {
    if (h !== "Bearer " + proof) throw new UnauthorizedException();
    return receiveEvidence(db, body);
  }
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
      if (e instanceof z.ZodError) throw new BadRequestException();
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
    if (!input.success) throw new UnauthorizedException();
    const staff = (
      await db.query(
        "select r.id,r.cells[3] as role from admin_ops.staff_keys k join admin_ops.records r on k.id=r.id where k.digest=$1 and r.screen='staff' and r.cells[5]='Đang hoạt động'",
        [hash(input.data.key)],
      )
    ).rows[0];
    const role = staff?.role || keys.get(input.data.key);
    if (
      !role ||
      !(
        await db.query(
          "select id from admin_ops.roles where name=$1 and active",
          [role],
        )
      ).rowCount
    )
      throw new UnauthorizedException();
    const token = secret();
    await db.query(
      "INSERT INTO admin_ops.sessions(actor,digest,expires,staff_id) VALUES($1,$2,now()+interval '1 hour',$3)",
      [role, hash("Bearer " + token), staff?.id],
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
            createFields: createFields[s.id],
            create:
              !system.has(s.id) &&
              (!Object.hasOwn(sources, s.id) ||
                Object.hasOwn(createFields, s.id)) &&
              can(s, role, "edit") &&
              s.create,
            actions: can(s, role, "action")
              ? s.actions.filter(
                  (a) =>
                    (system.has(s.id)
                      ? ["sessions", "role-assignments", "roles"].includes(s.id)
                      : !sources[s.id]) ||
                    special(s.id, a.key) ||
                    isReview(s.id, a.key) ||
                    Object.hasOwn(sources[s.id]?.commands || {}, a.key),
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
    if (
      system.has(id) &&
      !["sessions", "roles", "role-assignments"].includes(id)
    )
      throw new ForbiddenException();
    const input = command.safeParse(body);
    if (!input.success) throw new BadRequestException();
    const { action, fields, reason, revision } = input.data;
    const key = input.data.id || randomUUID();
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      let cells: string[];
      let accessKey: string | undefined;
      if (action === "create" && Object.hasOwn(createFields, id)) {
        if (!can(s, role, "edit") || !s.create) throw new ForbiddenException();
        if (!fields || input.data.id || revision !== 0)
          throw new BadRequestException();
        cells = [await create(client, id, key, fields)];
      } else if (id === "roles") {
        if (!can(s, role, "action") || !["activate", "lock"].includes(action))
          throw new ForbiddenException();
        const updated = await client.query(
          "update admin_ops.roles set active=not active,version=version+1 where id=$1 and name<>'system' and version=$2 and active=$3 returning name",
          [key, revision, action === "lock"],
        );
        if (!updated.rowCount) throw new ConflictException();
        if (action === "lock")
          await client.query(
            "update admin_ops.sessions set expires=now() where actor=$1",
            [updated.rows[0].name],
          );
        cells = [action === "lock" ? "Tạm khóa" : "Đang hoạt động"];
      } else if (id === "role-assignments" && action === "approve") {
        if (!can(s, role, "action")) throw new ForbiddenException();
        const activated = await client.query(
          "update admin_ops.records set cells[5]='Đang hoạt động',revision=revision+1 where id=$1 and revision=$2 and screen='staff' and cells[5]='Chờ duyệt'",
          [key, revision],
        );
        if (!activated.rowCount) throw new ConflictException();
        accessKey = secret();
        await client.query(
          "insert into admin_ops.staff_keys(id,digest) values($1,$2)",
          [key, hash(accessKey)],
        );
        cells = ["Đang hoạt động"];
      } else if (id === "role-assignments") {
        if (action !== "revoke" || !can(s, role, "action"))
          throw new ForbiddenException();
        if (
          !(
            await client.query(
              "update admin_ops.records set cells[5]='Tạm khóa',revision=revision+1 where screen='staff' and id=$1 and revision=$2 and cells[5]='Đang hoạt động'",
              [key, revision],
            )
          ).rowCount
        )
          throw new ConflictException();
        await client.query(
          "update admin_ops.sessions set expires=now() where staff_id=$1",
          [key],
        );
        cells = ["Đã thu hồi"];
      } else if (id === "sessions" && action === "start") {
        if (!can(s, role, "action")) throw new ForbiddenException();
        accessKey = secret();
        const issued = await client.query(
          `with prev as (
 update admin_ops.sessions set revoked=false where public_id=$1 and revoked and staff_id is not null returning staff_id)
 update admin_ops.staff_keys k set digest=$2 from prev,admin_ops.records r where prev.staff_id=k.id and r.id=k.id and r.cells[5]='Đang hoạt động'`,
          [key, hash(accessKey)],
        );
        if (!issued.rowCount) throw new ConflictException();
        cells = ["Đã cấp mã đăng nhập mới"];
      } else if (id === "sessions") {
        if (action !== "revoke" || !input.data.id || !can(s, role, "action"))
          throw new ForbiddenException();
        if (
          !(
            await client.query(
              "update admin_ops.sessions set expires=now(),revoked=true where public_id=$1 and digest<>$2 and expires>now()",
              [key, hash(h)],
            )
          ).rowCount
        )
          throw new ConflictException();
        cells = ["Đã thu hồi"];
      } else if (special(id, action)) {
        if (id === "cms-versions" && role !== "content")
          throw new ForbiddenException();
        if (!input.data.id || fields || !can(s, role, "action"))
          throw new ForbiddenException();
        if (needsReceipt(id, action)) await confirm(client, id, key, revision);
        else if (id === "cms-versions")
          await versionDecision(client, key, revision, action);
        else if (id === "physical")
          await release(client, key, revision, action === "reject");
        else await dispatch(client, action, key, revision, reason);
        cells = [s.actions.find((a) => a.key === action)?.next || action];
      } else if (isReview(id, action)) {
        if (!can(s, role, "action") || !input.data.id || fields)
          throw new ForbiddenException();
        await client.query("select pg_advisory_xact_lock(hashtext($1))", [
          id + "/" + key,
        ]);
        const row = (await read(client, id)).find((r) => r.id === key);
        if (!row) throw new ConflictException();
        cells = [
          await decide(
            client,
            id,
            row,
            action,
            revision,
            input.data.review || 0,
          ),
        ];
      } else if (sources[id]) {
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
        if (action === "renew") {
          if (!input.data.until) throw new BadRequestException();
          args.push(input.data.until);
        } else if (sql.includes("$5")) {
          if (input.data.delta === undefined) throw new BadRequestException();
          args.push(String(input.data.delta));
        }
        const result = await client.query(sql, args);
        if (result.rowCount !== 1) throw new ConflictException();
        if (id === "returns" && action === "refund-request") {
          const refund = await client.query(
            `insert into enab.refund(order_id,payment_id,case_id,request_key,amount,status)
 select r.order_id,p.id,r.id,'case:'||r.id::text,floor((i.line_total-i.allocated_discount)*r.quantity::numeric/i.quantity),'pending' from enab.return_case r join enab.payment p on p.order_id=r.order_id and p.status='succeeded' join enab.order_item i on i.id=r.item_id where r.id=$1`,
            [key],
          );
          if (refund.rowCount !== 1) throw new ConflictException();
        }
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
        if (
          id === "staff" &&
          !spec.groups.some(
            (g) =>
              g.role === fields[1] && g.id === fields[2] && g.role !== "system",
          )
        )
          throw new BadRequestException();
        const status =
          id === "staff"
            ? "Chờ duyệt"
            : s.actions.find((a) => a.from.includes("Bản nháp"))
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
        if (id === "staff" && action === "lock")
          await client.query(
            "update admin_ops.sessions set expires=now() where staff_id=$1",
            [key],
          );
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
      return { id: key, accessKey };
    } catch (e) {
      await client.query("ROLLBACK");
      if (e instanceof z.ZodError) throw new BadRequestException();
      if (
        e instanceof Error &&
        "code" in e &&
        /^(23|22|P00)/.test(String(e.code))
      )
        throw new ConflictException();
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
 CREATE TABLE IF NOT EXISTS admin_ops.community_block(id uuid primary key references enab.account);
 CREATE TABLE IF NOT EXISTS admin_ops.receipt(event uuid primary key,target uuid,screen text,reference text,amount bigint,used_at timestamptz,unique(screen,target),unique(screen,reference));
 CREATE TABLE IF NOT EXISTS admin_ops.roles(id uuid primary key default gen_random_uuid(),name text unique not null,active boolean default true,version integer default 1);
 CREATE TABLE IF NOT EXISTS admin_ops.assistance(id uuid primary key,status text not null,version int not null);
 CREATE TABLE IF NOT EXISTS admin_ops.sessions(id bigserial primary key,actor text not null,digest text unique not null,expires timestamptz not null);
 CREATE TABLE IF NOT EXISTS admin_ops.records(id uuid primary key,screen text not null,cells text[] not null,revision int not null default 1,updated timestamptz default now());
 ALTER TABLE admin_ops.sessions ADD COLUMN IF NOT EXISTS revoked boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS public_id uuid UNIQUE DEFAULT gen_random_uuid(), ADD COLUMN IF NOT EXISTS staff_id uuid;
 CREATE TABLE IF NOT EXISTS admin_ops.staff_keys(id uuid PRIMARY KEY references admin_ops.records,digest text unique not null);
 CREATE TABLE IF NOT EXISTS admin_ops.review(screen text,target text,status text,baseline bigint,version int,PRIMARY KEY(screen,target));
 CREATE TABLE IF NOT EXISTS admin_ops.audit(id bigserial primary key,at timestamptz default now(),actor text,target text,action text,reason text,result text,access boolean);
 CREATE INDEX IF NOT EXISTS ops_screen ON admin_ops.records(screen,updated);`);
  await db.query(
    "insert into admin_ops.roles(name) select unnest($1::text[]) on conflict do nothing",
    [spec.groups.map((g) => g.role)],
  );
  const app = await NestFactory.create(App, { logger: ["error"] });
  await app.listen(demo ? 4323 : 4313, "127.0.0.1");
  console.log("channel " + intake);
  console.log("proof " + proof);
  for (const [key, role] of keys) console.log(role + " " + key);
}
void start();
