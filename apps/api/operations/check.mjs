import { spawn, execFileSync } from "node:child_process";
import { randomUUID, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createInterface } from "node:readline";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { exercise } from "./browser.mjs";
const spec = JSON.parse(readFileSync("apps/api/operations/spec.json"));
const database = "ops_test_" + randomBytes(8).toString("hex");
const mode = process.argv[2];
const manual = mode === "manual" || mode === "demo";
const browser = mode === "browser" || mode === "demo-browser";
const demo = ["demo", "demo-browser", "demo-test"].includes(mode)
  ? await (await import("./demo.mjs")).startDemo(database, manual || browser)
  : null;
const portal = `http://127.0.0.1:${demo ? 4320 : 4310}/admin/portal`;
const docker = (...args) =>
  execFileSync(
    "docker",
    ["exec", demo?.id ?? "enab-cuong-postgres-1", ...args],
    {
      encoding: "utf8",
    },
  );
const sql = (query) =>
  docker(
    "psql",
    "-U",
    "enab_owner",
    "-d",
    database,
    "-At",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    query,
  ).trim();
if (!demo) docker("createdb", "-U", "enab_owner", database);
try {
  if (!demo)
    docker(
      "sh",
      "-ec",
      "pg_dump -U enab_owner enab_local | psql -U enab_owner -v ON_ERROR_STOP=1 -q " +
        database,
    );
  const proc = spawn(
    process.execPath,
    ["--import", "tsx", "apps/api/operations/server.ts"],
    {
      env: {
        ...process.env,
        ...demo?.env,
        OPS_TEST_DATABASE: database,
        TSX_TSCONFIG_PATH: resolve("apps/api/operations/tsconfig.json"),
      },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  const keys = {};
  const url = demo ? "http://127.0.0.1:4323/" : "http://127.0.0.1:4313/";
  async function call(path, token = "", body, expected = body ? 201 : 200) {
    const r = await fetch(url + path, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    assert.equal(r.status, expected, path + " " + r.status);
    return r.json();
  }
  try {
    for await (const line of createInterface({ input: proc.stdout })) {
      const [role, key] = line.split(" ");
      if (key?.length === 64) keys[role] = key;
      if (Object.keys(keys).length === 13) break;
    }
    assert.equal(Object.keys(keys).length, 13);
    await call("workspace", "", undefined, 401);
    await call("login", "", { key: "invalid" }, 401);
    if (manual || browser) {
      const user = randomUUID();
      sql(`insert into enab.account(id,auth_subject,email,display_name,status) values('${user}','uat-${user}','${user}@example.invalid','UAT Buyer','active');
 insert into enab.application(applicant_id,legal_name,status,subject_type,submitted_at) values('${user}','UAT Seller','submitted','individual',now());
 insert into enab.ticket(requester_id,topic,detail,status) values('${user}','UAT Support','Test ticket','open');`);
      const shop = sql(
        "select id from enab.shop where status='active' limit 1",
      );
      if (shop)
        await call("events", keys.channel, {
          event: randomUUID(),
          screen: "b2b-app",
          fields: [shop, "UAT Bulk", "10/100", "5", "2028"],
        });
      await call("events", keys.channel, {
        event: randomUUID(),
        screen: "posts",
        fields: ["UAT Post", "UAT Author", "UAT Topic"],
      });
    }
    if (manual) {
      console.log("Temporary database ready. Use a role key at " + portal);
      for (const [role, key] of Object.entries(keys))
        if (role !== "channel" && role !== "proof") console.log(role, key);
      console.log("Press Enter to stop and discard this temporary copy.");
      await new Promise((done) => {
        process.stdin.resume();
        process.stdin.once("data", done);
        process.once("SIGINT", done);
        proc.once("exit", done);
        demo?.web?.once("exit", done);
      });
      process.stdin.pause();
    }
    if (browser) await exercise(keys, spec, portal);
    for (const g of spec.groups) {
      if (mode && mode !== "demo-test" && !mode.split(",").includes(g.id))
        continue;
      const { token } = await call("login", "", { key: keys[g.role] });
      const { screens } = await call("workspace", token);
      assert.deepEqual(
        screens.map((s) => s.id),
        spec.screens
          .filter((s) => s.permissions[g.role].includes("view"))
          .map((s) => s.id),
      );
      for (const s of screens) {
        if (s.group === g.id) {
          const prototype = spec.screens.find((t) => t.id === s.id);
          assert.deepEqual(
            s.actions.map((a) => a.key),
            prototype.actions.map((a) => a.key),
            "prototype actions " + s.id,
          );
        }
        const rows = await call("rows/" + s.id, token);
        for (const row of rows)
          assert.equal(row.values.length, s.labels.length, s.id);
      }
      if (g.id === "cms") {
        const { id } = await call("rows/banners", token, {
          action: "create",
          fields: ["test", "home", "now"],
          revision: 0,
          reason: "test",
        });
        await call(
          "rows/banners",
          token,
          { id, action: "publish", revision: 1, reason: "test" },
          400,
        );
        let revision = 1;
        for (const action of ["submit", "approve", "publish", "hide"])
          await call(
            ["approve", "publish"].includes(action)
              ? "rows/cms-versions"
              : "rows/banners",
            token,
            {
              id,
              action,
              revision: revision++,
              reason: "test",
            },
          );
        assert.equal(
          sql(
            "select count(*) from enab.content where id='" +
              id +
              "' and ends_at is not null",
          ),
          "1",
        );
      }
      if (g.id === "support") {
        const id = sql(
          "with a as (insert into enab.account(auth_subject,email,display_name,status) values('test-support','test-support@example.invalid','Test','active') returning id) insert into enab.ticket(requester_id,topic,detail,status) select id,'test','test','open' from a returning id",
        ).split("\n")[0];
        for (const action of ["assign", "reply", "reopen", "resolve"]) {
          const ticket = (await call("rows/tickets", token)).find(
            (r) => r.id === id,
          );
          await call("rows/tickets", token, {
            id,
            action,
            revision: ticket.revision,
            reason: "support check",
          });
        }
        assert.equal(
          sql(
            "select count(*) from enab.ticket_reply where ticket_id='" +
              id +
              "'",
          ),
          "1",
        );
      }
      if (g.id === "finance") {
        const target = randomUUID();
        sql(
          "insert into admin_ops.records(id,screen,cells) values('" +
            target +
            "','auction-orders',array['" +
            target +
            "','lot','winner','500','2027','Chờ thanh toán'])",
        );
        const receipt = {
          event: randomUUID(),
          target,
          screen: "auction-finance",
          reference: randomUUID(),
          amount: "500",
        };
        await call("receipts", token, receipt, 401);
        const row = (await call("rows/auction-finance", token)).find(
          (r) => r.id === target,
        );
        const match = {
          action: "match",
          id: target,
          revision: row.revision,
          reason: "check",
        };
        await call("rows/auction-finance", token, match, 403);
        await call("receipts", keys.proof, receipt);
        await call("receipts", keys.proof, receipt, 409);
        await call("rows/auction-finance", token, match);
        await call("rows/auction-finance", token, match, 403);
      }
      if (g.id === "finance") {
        const { id } = await call("rows/fees", token, {
          action: "create",
          fields: ["Fee", "Marketplace", "1%", "2026"],
          revision: 0,
          reason: "test",
        });
        await call("rows/fees", token, {
          id,
          action: "publish",
          revision: 1,
          reason: "test",
        });
        await call(
          "rows/payments",
          token,
          { id, action: "succeed", revision: 1, reason: "test" },
          403,
        );
        await call(
          "rows/payouts",
          token,
          { id, action: "record-payout", revision: 1, reason: "test" },
          403,
        );
      }
      if (g.id === "b2b") {
        const shop = sql(
          "select id from enab.shop where status='active' limit 1",
        );
        assert.ok(shop);
        const event = {
          event: randomUUID(),
          screen: "b2b-app",
          fields: [shop, "Bulk Purchasing", "10/100", "5", "2028"],
        };
        await call("events", token, event, 401);
        await call("events", keys.channel, event);
        await call("events", keys.channel, event, 409);
        await call("rows/b2b-app", token, {
          action: "pilot",
          id: event.event,
          revision: 1,
          reason: "check",
        });
        const grant = (await call("rows/b2b-grants", token)).find(
          (r) => r.values[1] === shop,
        );
        assert.equal(grant.values.at(-1), "Pilot");
        await call("rows/b2b-grants", token, {
          action: "active-b2b",
          id: grant.id,
          revision: 1,
          reason: "check",
        });
      }
      if (g.id === "academy") {
        for (const screen of ["courses", "workshops"]) {
          const path = "rows/" + screen;
          const { id } = await call(path, token, {
            action: "create",
            fields: ["Test", "2027", "1"],
            revision: 0,
            reason: "test",
          });
          let revision = 1;
          for (const action of ["submit", "approve", "publish"])
            await call(path, token, {
              id,
              action,
              revision: revision++,
              reason: "check",
            });
          const key = randomUUID();
          const event = {
            event: key,
            screen: screen === "courses" ? "learners" : "event-regs",
            fields: ["learner", id, "0%"],
          };
          await call("events", keys.channel, event);
          if (screen === "courses") {
            await call("events", keys.channel, {
              event: randomUUID(),
              screen: "learning-events",
              fields: [key, "lesson", "today", "100%"],
            });
            assert.ok(
              (await call("rows/certificates", token)).some(
                (r) => r.values[2] === id,
              ),
            );
          } else {
            await call("events", keys.channel, {
              ...event,
              event: randomUUID(),
              fields: ["next", id, "0"],
            });
            assert.ok(
              (await call("rows/workshop-waitlist", token)).some(
                (r) => r.values[2] === id,
              ),
            );
            await call("rows/event-regs", token, {
              id: key,
              revision: 1,
              action: "cancel",
              reason: "check",
            });
            assert.ok(
              (await call("rows/event-regs", token)).some(
                (r) => r.values[2] === id && r.values[1] === "next",
              ),
            );
          }
        }
      }
      if (g.id === "community") {
        const live = randomUUID(),
          lot = randomUUID();
        await call("events", keys.channel, {
          event: live,
          screen: "lives",
          fields: ["session", "host", "tag", "0"],
        });
        await call("rows/lives", token, {
          id: live,
          action: "approve",
          revision: 1,
          reason: "check",
        });
        await call("events", keys.channel, {
          event: lot,
          screen: "auction-lots",
          fields: [live, "item", "100", "0"],
        });
        await call("rows/auction-lots", token, {
          id: lot,
          action: "open",
          revision: 1,
          reason: "check",
        });
        const bid = (amount) => ({
          event: randomUUID(),
          screen: "auction-bids",
          fields: [lot, "user", amount, "now"],
        });
        await call("events", keys.channel, bid("150"));
        await call("events", keys.channel, bid("120"), 409);
        await call("rows/auction-lots", token, {
          id: lot,
          action: "end",
          revision: 3,
          reason: "check",
        });
        await call("events", keys.channel, bid("160"), 409);
        assert.ok(
          (await call("rows/auction-orders", token)).some(
            (r) => r.values[1] === lot && r.values[3] === "150",
          ),
        );
      }
      if (g.id === "impact") {
        const id = randomUUID();
        await call("events", keys.channel, {
          event: id,
          screen: "beneficiaries",
          fields: ["user", "claim", "consent", "—"],
        });
        await call(
          "rows/beneficiaries",
          token,
          { id, action: "approve", revision: 1, reason: "check" },
          409,
        );
      }
      if (g.id === "system") {
        const role = (await call("rows/roles", token)).find(
          (r) => r.values[0] === "catalog",
        );
        await call("rows/roles", token, {
          id: role.id,
          action: "lock",
          revision: role.revision,
          reason: "test",
        });
        await call("login", "", { key: keys.catalog }, 401);
        await call("rows/roles", token, {
          id: role.id,
          action: "activate",
          revision: role.revision + 1,
          reason: "test",
        });
        const { id } = await call("rows/staff", token, {
          action: "create",
          fields: ["Alex", "catalog", "catalog"],
          revision: 0,
          reason: "test",
        });
        const { accessKey } = await call("rows/role-assignments", token, {
          action: "approve",
          id,
          revision: 1,
          reason: "test",
        });
        const staff = await call("login", "", { key: accessKey });
        assert.equal((await call("workspace", staff.token)).role, "catalog");
        await call("rows/staff", token, {
          action: "lock",
          id,
          revision: 2,
          reason: "test",
        });
        await call("workspace", staff.token, undefined, 401);
        await call("login", "", { key: accessKey }, 401);
      }
      if (g.id === "catalog") {
        const create = async (screen, fields) =>
          (
            await call("rows/" + screen, token, {
              action: "create",
              fields,
              reason: "test",
              revision: 0,
            })
          ).id;
        const category = await create("taxonomy", [
          "test-" + randomUUID(),
          "-",
        ]);
        const row = (await call("rows/taxonomy", token)).find(
          (r) => r.id === category,
        );
        await call("rows/taxonomy", token, {
          id: category,
          revision: row.revision,
          action: "activate",
          reason: "test",
        });
        const product = await create("products", [
          "Test",
          sql("select id from enab.shop where status='active' limit 1"),
          category,
          "test",
        ]);
        const sku = await create("variants", [
          product,
          "TEST-" + randomUUID(),
          "Red",
          "piece",
          "10000",
          "5",
        ]);
        assert.equal(
          sql("select stock from enab.sku where id='" + sku + "'"),
          "5",
        );
        const variant = (await call("rows/variants", token)).find(
          (r) => r.id === sku,
        );
        await call("rows/variants", token, {
          id: sku,
          action: "activate",
          revision: variant.revision,
          reason: "test",
        });
        const stock = (await call("rows/inventory", token)).find(
          (r) => r.id === sku,
        );
        const adjust = {
          id: sku,
          action: "adjust-stock",
          revision: stock.revision,
          reason: "test",
          delta: -6,
        };
        await call("rows/inventory", token, adjust, 409);
        await call("rows/inventory", token, { ...adjust, delta: 3 });
        assert.equal(
          sql("select stock from enab.sku where id='" + sku + "'"),
          "8",
        );
      }
      if (g.id === "orders") {
        const order = (await call("rows/orders", token)).find(
          (r) => r.values.at(-1) === "Chờ xác nhận",
        );
        if (order)
          await call("rows/orders", token, {
            action: "seller-confirm",
            id: order.id,
            revision: order.revision,
            reason: "check",
          });
      }
      if (g.id === "support") {
        const slot = sql(
          "insert into cuog.assistance_slot(partner,service,starts_at,ends_at,fee_vnd,capacity,reserved,created_by) select 'test','packing',now(),now()+interval '2 hours',100,1,1,owner_id from enab.shop where status='active' limit 1 returning id",
        ).split("\n")[0];
        const id = sql(
          "insert into cuog.assistance_request(shop_id,requester_id,slot_id,request_key) select id,owner_id,'" +
            slot +
            "',gen_random_uuid() from enab.shop where status='active' limit 1 returning id",
        ).split("\n")[0];
        let revision = 0;
        for (const action of ["assign", "accept", "appointment", "cancel"])
          await call("rows/physical", token, {
            action,
            id,
            revision: revision++,
            reason: "check",
          });
        assert.equal(
          sql(
            "select reserved from cuog.assistance_slot where id='" + slot + "'",
          ),
          "0",
        );
      }
      if (g.id === "identity") {
        const id = sql(
          "insert into enab.account(auth_subject,email,display_name,status) values('ops-test','ops-test@example.invalid','Test','active') returning id",
        ).split("\n")[0];
        const buyer = (await call("rows/buyers", token)).find(
          (r) => r.id === id,
        );
        const lock = {
          id,
          revision: buyer.revision,
          action: "lock",
          reason: "test",
        };
        await call("rows/buyers", token, { ...lock, reason: " " }, 400);
        await call("rows/buyers", token, lock);
        await call("rows/buyers", token, lock, 409);
        assert.equal(
          sql("select status from enab.account where id='" + id + "'"),
          "locked",
        );
        await call("rows/buyers", token, {
          ...lock,
          action: "activate",
          revision: (await call("rows/buyers", token)).find((r) => r.id === id)
            .revision,
        });
        const application = sql(
          "insert into enab.application(applicant_id,legal_name,status,subject_type) values('" +
            id +
            "','Tester','submitted','individual') returning id",
        ).split("\n")[0];
        const record = (await call("rows/seller-app", token)).find(
          (r) => r.id === application,
        );
        const decision = {
          id: application,
          revision: record.revision,
          action: "start-review",
          reason: "check",
        };
        await call("rows/seller-app", token, decision);
        await call("rows/seller-app", token, decision, 409);
        await call("rows/seller-app", token, {
          id: application,
          revision: record.revision,
          action: "approve",
          reason: "test",
        });
        assert.equal(
          sql(
            "select count(*) from enab.shop where application_id='" +
              application +
              "'",
          ),
          "1",
        );
      }
      const denied = spec.screens.find(
        (s) => !s.permissions[g.role].includes("view"),
      );
      await call("rows/" + denied.id, token, undefined, 403);
      await call("rows/" + denied.id, token, {}, 403);
      await call("logout", token, {});
      await call("workspace", token, undefined, 401);
      console.log(g.id, screens.length, "screens and role boundaries passed");
    }
  } finally {
    proc.kill();
    if (proc.exitCode === null && proc.signalCode === null)
      await once(proc, "exit");
  }
} finally {
  if (demo) demo.stop();
  else docker("dropdb", "-U", "enab_owner", "--force", database);
}
