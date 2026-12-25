import { spawn, execFileSync } from "node:child_process";
import { randomUUID, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createInterface } from "node:readline";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
const spec = JSON.parse(readFileSync("apps/api/operations/spec.json"));
const database = "ops_test_" + randomBytes(8).toString("hex");
const docker = (...args) =>
  execFileSync("docker", ["exec", "enab-cuong-postgres-1", ...args], {
    encoding: "utf8",
  });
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
docker("createdb", "-U", "enab_owner", database);
try {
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
        OPS_TEST_DATABASE: database,
        TSX_TSCONFIG_PATH: resolve("apps/api/operations/tsconfig.json"),
      },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  const keys = {};
  const url = "http://127.0.0.1:4313/";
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
      if (Object.keys(keys).length === 12) break;
    }
    assert.equal(Object.keys(keys).length, 12);
    await call("workspace", "", undefined, 401);
    await call("login", "", { key: "invalid" }, 401);
    for (const g of spec.groups) {
      if (process.argv[2] && !process.argv[2].split(",").includes(g.id))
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
          await call("rows/banners", token, {
            id,
            action,
            revision: revision++,
            reason: "test",
          });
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
    if (proc.exitCode === null) await once(proc, "exit");
  }
} finally {
  docker("dropdb", "-U", "enab_owner", "--force", database);
}
