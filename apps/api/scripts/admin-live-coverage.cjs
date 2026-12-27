// Hosted QA. Only aggregate counts leave this process. No grants or provider calls.
require("reflect-metadata");
const assert = require("node:assert/strict");
const { randomUUID: id } = require("node:crypto");
const { createPool } = require("../src/database.ts");
const { AdminService } = require("../src/admin/service.ts");
const { WorkflowService } = require("../src/admin/workflows.ts");
const { AdminTrial } = require("../src/admin/trial.ts");
const { WorkspaceContext } = require("../src/workspace/context.ts");
const { adminTables } = require("../src/admin/tables.ts");
const { sourceTables } = require("../src/admin/source-tables.ts");
const { caseQueueSpecs, adminQueueSpecs } = require("../src/admin/queues.ts");
const { adminScreens } = require("@enab/shared/admin");
const pool = createPool();
let stage = "setup";
async function main() {
  if (!process.argv.includes("--run"))
    throw Error("Use --run for rollback checks");
  const c = await pool.connect();
  const nonce = id(),
    title = "Admin QA " + nonce;
  try {
    await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
    await c.query(
      "SET LOCAL statement_timeout='15s';SET LOCAL lock_timeout='2s'",
    );
    assert.equal(
      (await c.query("select current_user as u")).rows[0].u,
      "enab_app",
    );
    const { rows: accounts } = await c.query(
      "SELECT id FROM enab.account WHERE lower(email)=ANY($1::text[]) AND closed_at IS NULL AND status='active' ORDER BY lower(email)",
      [["qn98518@gmail.com", "quannmth03121@fpt.edu.vn"]],
    );
    assert.equal(accounts.length, 2);
    const [a, b] = accounts.map((x) => x.id);
    const ctx = new WorkspaceContext(pool);
    ctx.tx = async (actor, work) => {
      await c.query("SAVEPOINT request");
      try {
        await c.query("select set_config('enab.actor_id',$1,true)", [actor]);
        const result = await work(c);
        await c.query("RELEASE SAVEPOINT request");
        return result;
      } catch (error) {
        await c.query("ROLLBACK TO SAVEPOINT request");
        throw error;
      }
    };
    const admin = new AdminService(ctx),
      service = new WorkflowService(ctx),
      trial = new AdminTrial(ctx);
    const all = Object.entries({ ...adminTables, ...sourceTables });
    const access = await admin.access(a);
    const other = await admin.access(b);
    console.log(
      "QA visible of",
      adminScreens.length,
      access.screens.length,
      other.screens.length,
    );
    stage = "real aggregate queries";
    let populated = 0;
    // Count using runtime RLS, without printing private records or assuming UI access.
    for (let i = 0; i < all.length; i += 10) {
      const part = all.slice(i, i + 10);
      stage = "aggregate " + part.map(([k]) => k).join(",");
      const sql = part
        .map(
          ([, t]) =>
            "select count(*)::int n from (select v.* from (" +
            t.select +
            ") v limit 12) sub",
        )
        .join(" UNION ALL ");
      const result = await c.query(sql);
      populated += result.rows.filter((x) => x.n > 0).length;
    }
    console.log("PASS runtime projections", all.length, "nonempty", populated);
    stage = "queues";
    const queues = [...adminQueueSpecs(), ...caseQueueSpecs()];
    const result = await c.query(queues.map((q) => q[3]).join(" UNION ALL "), [
      a,
    ]);
    assert.equal(result.rows.length, queues.length);
    console.log(
      "PASS queues",
      result.rows.length,
      "QA summary",
      (await admin.summary(a)).queues.length,
    );
    let visible = 0,
      nonempty = 0;
    for (const [screen, t] of all) {
      if (!access.permissions.includes(t.permission)) continue;
      stage = "list " + screen;
      const page = await admin.list(a, screen, { size: 12 });
      assert.ok(page.items.length <= 12 && page.total >= page.items.length);
      if (page.total > 0) nonempty++;
      visible++;
    }
    console.log("PASS authorized page reads", visible, "nonempty", nonempty);
    stage = "QA workflow checks";
    const send = (
      actor,
      screen,
      action,
      fields = {},
      row = {},
      requestKey = id(),
    ) => {
      stage = screen + " " + action;
      return service.command(actor, {
        screen,
        action,
        fields,
        reason: "QA transaction rollback",
        requestKey,
        ...(action === "create"
          ? { title }
          : { id: row.id, revision: row.revision }),
      });
    };
    let r = await send(a, "course-categories", "create", {
      level: "Cơ bản",
      skills: "QA",
      position: 1,
    });
    const active = await send(b, "course-categories", "activate", {}, r);
    await assert.rejects(
      send(b, "course-categories", "activate", {}, r),
      (e) => e.getStatus?.() === 409,
    );
    await send(b, "course-categories", "lock", {}, active);
    const priv = await send(a, "privacy", "create", {
      type: "Truy xuất",
      details: "QA",
    });
    assert.ok((await service.mine(a)).rows.some((x) => x.id === priv.id));
    assert.ok(!(await service.mine(b)).rows.some((x) => x.id === priv.id));
    console.log(
      "PASS category activation, stale revision, lock and privacy isolation",
    );
    const product = (
      await c.query("SELECT id FROM enab.product WHERE status='live' LIMIT 1")
    ).rows[0];
    const violation = await send(a, "violations", "create", {
      productId: product.id,
      type: "Khác",
      evidence: "QA",
    });
    const assigned = await send(b, "violations", "assign", {}, violation);
    await send(b, "violations", "resolve", {}, assigned);
    const photo = await send(a, "ai-photo", "create", {
      productId: product.id,
      criteria: "QA",
    });
    await send(b, "ai-photo", "retry", {}, photo);
    console.log("PASS live product review, resolution and image metadata");
    stage = "visits";
    const session = id();
    await admin.access(a, {
      session,
      expires: new Date(Date.now() + 3600000).toISOString(),
    });
    assert.equal(
      (await c.query("select enab.admin_session_revoked($1) as v", [session]))
        .rows[0].v,
      false,
    );
    stage = "isolated trial";
    const old = await trial.run(a),
      second = await trial.run(b);
    const reset = await trial.run(a, {
      revision: old.revision,
      event: { type: "reset" },
    });
    const start = await trial.run(a, {
      revision: reset.revision,
      event: { type: "start", tag: "pwd", donations: true },
    });
    assert.equal(start.state.on, true);
    assert.deepEqual(await trial.run(b), second);
    console.log("PASS visits and private practice isolation");
    await c.query("ROLLBACK");
    await c.query("BEGIN READ ONLY");
    await c.query("select set_config('enab.actor_id',$1,true)", [a]);
    assert.equal(
      (await c.query("SELECT id FROM enab.admin_case WHERE title=$1", [title]))
        .rowCount,
      0,
    );
    assert.equal(
      (
        await c.query("SELECT id FROM enab.admin_visit WHERE session_id=$1", [
          session,
        ])
      ).rowCount,
      0,
    );
    console.log("PASS rollback verified");
  } finally {
    await c.query("ROLLBACK").catch(() => {});
    c.release();
  }
}
main()
  .catch((e) => {
    console.error(
      "FAIL",
      stage,
      e.code,
      e.constraint,
      e.getStatus?.(),
      e.message?.match(/permission denied for [\w ]+/)?.[0],
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
