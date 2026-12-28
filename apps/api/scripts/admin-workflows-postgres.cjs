// Disposable in-memory PostgreSQL only. Run in apps/api with node --import tsx.
// Provide @electric-sql/pglite 0.3.14 via NODE_PATH if not installed locally.
require("reflect-metadata");
const assert = require("node:assert/strict");
const { randomUUID: id } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { PGlite } = require("@electric-sql/pglite");
const { communityCommand } = require("../src/community/command.ts");
const { WorkflowService } = require("../src/admin/workflows.ts");
const { AdminTrial } = require("../src/admin/trial.ts");
const { B2BService } = require("../src/b2b/service.ts");
const { caseQueueSpecs } = require("../src/admin/queues.ts");
const { AdminService } = require("../src/admin/service.ts");
const { AdminCatalog } = require("../src/admin/catalog.ts");
const { WorkspaceContext } = require("../src/workspace/context.ts");
const { workflowTables } = require("../src/admin/workflow-tables.ts");
const A = id(),
  B = id(),
  user = id(),
  shop = id(),
  grant = id(),
  product = id(),
  claim = id(),
  assessment = id();
const now = () => new Date(Date.now() + 86400000).toISOString();
const db = new PGlite();
let stage = "bootstrap";
const main = async () => {
  await db.exec(`CREATE SCHEMA enab;CREATE ROLE enab_app;CREATE ROLE anon;CREATE ROLE authenticated;
 CREATE TABLE enab.account(id uuid PRIMARY KEY,status text DEFAULT 'active',closed_at timestamptz,display_name text);
 CREATE TABLE enab.shop(id uuid PRIMARY KEY,owner_id uuid,name text,status text,application_id uuid);
 CREATE TABLE enab.application(id uuid PRIMARY KEY,status text,subject_type text,authority_until date,details jsonb,created_at timestamptz);
 CREATE TABLE enab.shop_role(shop_id uuid,user_id uuid,expires_at timestamptz,revoked_at timestamptz);
 CREATE TABLE enab.product(id uuid primary key,status text,workspace_revision int,shop_id uuid);
 CREATE TABLE enab.sku(id uuid,shop_id uuid,active boolean,code text);
 CREATE TABLE enab.listing(id uuid,product_id uuid,status text,version int,title text);
 CREATE TABLE enab.listing_image(listing_id uuid,alt text);
 CREATE TABLE enab.b2b_command(actor_id uuid, request_key uuid,input jsonb,result jsonb);
 CREATE TABLE enab.b2b_grant(id uuid PRIMARY KEY,shop_id uuid,capability text,status text,revision integer,policy_id uuid,assessment_id uuid,reason text);
 CREATE TABLE enab.b2b_assessment(id uuid PRIMARY KEY,shop_id uuid,submitted_by uuid,capability text,status text,gates jsonb,revision int,updated_at timestamptz);
 CREATE TABLE enab.b2b_offer(id uuid,grant_id uuid,status text,revision int,updated_at timestamptz);
 CREATE TABLE enab.external_event(provider text,event_key text,event_type text,correlation_id uuid,received_at timestamptz,processed_at timestamptz,last_error_code text,attempts int);
 CREATE TABLE enab.payment(id uuid DEFAULT gen_random_uuid(),amount bigint,provider text,currency text,order_id uuid,external_ref text,failure_code text,status text,created_at timestamptz DEFAULT now());
 CREATE TABLE enab.category(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text,parent_id uuid,active boolean,rules jsonb);
 CREATE TABLE enab.admin_command(actor_id uuid,request_key uuid,input jsonb,result jsonb,PRIMARY KEY(actor_id,request_key));
 CREATE TABLE enab.community_live(host_id uuid,status text,revision int);
 CREATE TABLE enab.community_record(author_id uuid);
 CREATE TABLE enab.community_membership(account_id uuid);
 CREATE TABLE enab.community_tag(account_id uuid);
 CREATE TABLE enab.academy_resource(kind text,data jsonb,id uuid,title text,status text);
 CREATE TABLE enab.academy_enrollment(id uuid,account_id uuid,course_id uuid,passing_score int,required_units jsonb);
 CREATE TABLE enab.academy_certificate(id uuid,enrollment_id uuid,status text);
 CREATE TABLE enab.academy_submission(enrollment_id uuid,unit_id uuid,status text,score int);
 CREATE TABLE enab.academy_learning_event(enrollment_id uuid,unit_id uuid);
 CREATE TABLE enab.sales_order(created_at timestamptz,id uuid,order_no text,total bigint,currency text);
 CREATE TABLE enab.ticket(workspace_managed boolean,created_at timestamptz,resolved_at timestamptz,due_at timestamptz);
 CREATE TABLE enab.claim(id uuid,shop_id uuid,kind text,status text,withdrawn_at timestamptz,valid_until date);
 CREATE TABLE enab.account_roles(user_id uuid,role_code text,revoked_at timestamptz,expires_at timestamptz);
 CREATE TABLE enab.audit_event(id uuid default gen_random_uuid(),actor_id uuid,action text,entity_type text,entity_id uuid,correlation_id uuid,result text,reason text,shop_id uuid,actor_kind text,created_at timestamptz default now());
 CREATE TABLE enab.notification(recipient_id uuid,event_key text,body jsonb,UNIQUE(recipient_id,event_key));
 CREATE FUNCTION enab.api_actor() RETURNS uuid STABLE LANGUAGE sql AS $$SELECT nullif(current_setting('enab.actor_id',true),'')::uuid$$;
 CREATE FUNCTION enab.has_permission(uuid,text,uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT $1 IN ('${A}','${B}') OR ($1='${user}' AND $3='${shop}')$$;
 GRANT USAGE ON SCHEMA enab TO enab_app; GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA enab TO enab_app;
 INSERT INTO enab.account(id,display_name) VALUES('${A}','A'),('${B}','B'),('${user}','Member');
 INSERT INTO enab.application(id,status,subject_type) VALUES('${shop}','approved','individual');
 INSERT INTO enab.shop VALUES('${shop}','${user}','Test shop','active','${shop}');
 INSERT INTO enab.claim VALUES('${claim}','${shop}','kind','approved',null,null);
 INSERT INTO enab.product VALUES('${product}','live',2,'${shop}');
 INSERT INTO enab.b2b_assessment VALUES('${assessment}','${shop}','${user}','gift','submitted','{}',0,now());
 INSERT INTO enab.b2b_grant VALUES('${grant}','${shop}','gift','pilot',0,gen_random_uuid(),'${assessment}',null);`);
  stage = "migration";
  const ddl = readFileSync(
    "../../supabase/migrations/20261227033304_admin_workflows.sql",
    "utf8",
  ).replace(/COMMIT;\s*$/, "");
  await db.exec(ddl);
  await db.exec("SET LOCAL ROLE enab_app");
  const client = {
    async query(sql, args) {
      const result = await db.query(sql, args);
      return {
        rows: result.rows,
        rowCount: result.affectedRows || result.rows.length,
      };
    },
  };
  const ctx = new WorkspaceContext(null);
  ctx.tx = async (actor, work) => {
    await db.exec("SAVEPOINT op");
    try {
      await db.query("SELECT set_config('enab.actor_id',$1,true)", [actor]);
      const r = await work(client);
      await db.exec("RELEASE SAVEPOINT op");
      return r;
    } catch (e) {
      await db.exec("ROLLBACK TO SAVEPOINT op");
      throw e;
    }
  };
  const api = new WorkflowService(ctx),
    admin = new AdminService(ctx),
    trial = new AdminTrial(ctx);
  for (const screen of Object.keys(workflowTables)) {
    stage = screen;
    await admin.list(A, screen, { q: "x", status: "" });
  }
  console.log("PASS 24 workflow projections and filters");
  stage = "taxonomy edit";
  const catalog = new AdminCatalog(ctx);
  const category = {
    name: "Thủ công", parentId: null, originEvidenceRequired: false,
    attributes: [], reason: "Kiểm thử sửa danh mục", requestKey: id(),
  };
  const created = await catalog.category(A, category);
  const edit = { ...category, name: "Thủ công mỹ nghệ", revision: 1, requestKey: id() };
  const updated = await catalog.category(A, edit, created.id);
  assert.deepEqual(await catalog.category(A, edit, created.id), updated);
  await assert.rejects(catalog.category(B, { ...edit, requestKey: id() }, created.id), /đã thay đổi/);
  await assert.rejects(catalog.category(user, { ...edit, revision: 2, requestKey: id() }, created.id));
  const saved = (await admin.list(A, "taxonomy", { q: edit.name })).items[0];
  assert.equal(saved.revision, 2);
  assert.equal(saved.rules.origin_evidence_required, false);
  assert.equal(saved.status, "false");
  console.log("PASS category edit, replay, stale revision and permission");
  stage = "audit and payment exceptions";
  const order = id();
  await db.exec(`
    INSERT INTO enab.audit_event(action,reason) VALUES
      ('admin.account.status','{"before":"active","after":"locked","reason":"private"}'),
      ('admin.account.status','private');
    INSERT INTO enab.sales_order(id,order_no,total,currency) VALUES ('${order}','QA-01',350000,'VND');
    INSERT INTO enab.payment(order_id,amount,currency,status) VALUES
      ('${order}',350000,'VND','succeeded'), ('${order}',350001,'VND','succeeded'),
      ('${order}',350000,'USD','succeeded'), ('${order}',350000,'VND','failed');
  `);
  const audit = await admin.list(A, "audit", { q: "admin.account.status" });
  assert.equal(audit.total, 2);
  assert.equal(audit.items.filter(x => x.before_status === "active" && x.after_status === "locked").length, 1);
  assert.doesNotMatch(JSON.stringify(audit), /private|status_change/);
  const anomalies = await admin.list(A, "payment-exceptions", { ref: order, q: "QA-01" });
  assert.equal(anomalies.total, 3);
  assert.deepEqual(new Set(anomalies.items.map(x => x.discrepancy)),
    new Set(["Lệch số tiền", "Khác tiền tệ", "Lỗi giao dịch"]));
  console.log("PASS redacted audit and order-scoped payment discrepancies");
  stage = "certificate-eligibility";
  const course = id(), enrollment = id(), quiz = id();
  await db.exec(`
    INSERT INTO enab.academy_resource VALUES ('course','{"certificateEnabled":true}','${course}','Test','published');
    INSERT INTO enab.academy_enrollment VALUES ('${enrollment}','${user}','${course}',60,'[{"kind":"question","id":"${quiz}","passingScore":80}]');
    INSERT INTO enab.academy_submission VALUES ('${enrollment}','${quiz}','graded',79);
  `);
  const eligibility = async () => (await admin.list(A, "certificate-eligibility", {})).items[0];
  assert.equal((await eligibility()).remaining, 1);
  await db.exec("UPDATE enab.academy_submission SET score=80");
  assert.equal((await eligibility()).remaining, 0);
  assert.equal((await eligibility()).status, "eligible");
  console.log("PASS certificate eligibility at unit threshold");
  const send = (actor, screen, action, fields = {}, row = {}, key = id()) => {
    stage = screen + " " + action;
    return api.command(actor, {
      screen,
      action,
      fields,
      reason: "test review",
      requestKey: key,
      ...(action === "create"
        ? { title: "Example case" }
        : { id: row.id, revision: row.revision }),
    });
  };
  await assert.rejects(
    send(user, "carriers", "create", {}),
    (e) => e.getStatus() === 403,
  );
  const key = id(),
    d = { service: "Lấy hàng", region: "Hà Nội", contact: "Office" };
  let t = await send(A, "support-teams", "create", d, {}, key);
  assert.deepEqual(await send(A, "support-teams", "create", d, {}, key), t);
  const activeTeam = await send(A, "support-teams", "activate", {}, t);
  await assert.rejects(
    send(A, "support-teams", "activate", {}, t),
    (e) => e.getStatus() === 409,
  );
  let p = await send(user, "physical", "create", {
    shopId: shop,
    service: d.service,
    region: d.region,
    address: "address",
    appointment: now(),
  });
  p = await send(A, "physical", "assign", { teamId: t.id }, p);
  p = await send(
    A,
    "physical",
    "appointment",
    { appointment: now(), cost: 20000 },
    p,
  );
  await assert.rejects(send(B, "physical", "accept", { agreement: true }, p));
  await assert.rejects(send(A, "support-teams", "lock", {}, activeTeam), /Đội còn lịch/);
  p = await send(user, "physical", "accept", { agreement: true }, p);
  assert.equal(p.status, "confirmed");
  await assert.rejects(
    send(A, "physical", "work", {}, p),
    (e) => e.getStatus() === 409,
  );
  console.log(
    "PASS permissions, replay, stale versions, assignment, consent and appointment time",
  );
  let g = await send(A, "guidance", "create", {
    body: "test",
    task: "test",
    format: "Văn bản",
  });
  g = await send(A, "guidance", "submit", {}, g);
  await assert.rejects(
    send(A, "guidance", "approve", {}, g),
    (e) => e.getStatus() === 403,
  );
  g = await send(B, "guidance", "approve", {}, g);
  await send(B, "guidance", "publish", {}, g);
  stage = "member dashboard";
  assert.equal((await api.mine(user)).guidance.length, 1);
  for (const [screen, fields] of Object.entries({
    carriers: {
      region: "Huế",
      service: "Đóng gói",
      sla: 24,
      tracking: "Theo dõi",
    },
    "course-categories": { level: "Cơ bản", skills: "Kỹ năng", position: 1 },
    integrations: {
      service: "Video",
      environment: "Thử nghiệm",
      receipt: "Biên bản",
    },
    notifications: { channel: "Nội bộ", audience: "Tất cả", body: "Test" },
  })) {
    const draft = await send(A, screen, "create", fields);
    const active = await send(A, screen, "activate", {}, draft);
    await send(A, screen, "lock", {}, active);
  }
  for (const [screen, fields] of Object.entries({
    security: { scope: "Phiên", proposal: "Rà soát" },
    fees: {
      channel: "B2B",
      terms: "Chờ duyệt",
      effective: "2026-12-01",
      policy: "Test",
    },
  })) {
    const draft = await send(A, screen, "create", fields);
    await assert.rejects(
      send(A, screen, "publish", {}, draft),
      (e) => e.getStatus() === 403,
    );
    await send(B, screen, "publish", {}, draft);
  }
  const photo = await send(A, "ai-photo", "create", {
    productId: product,
    criteria: "Kiểm tra",
  });
  await send(A, "ai-photo", "retry", {}, photo);
  for (const [screen, fields] of Object.entries({
    privacy: { type: "Truy xuất", details: "Test" },
    backup: { type: "Sao lưu", reference: "test" },
  })) {
    const submission = await send(
      screen === "backup" ? A : user,
      screen,
      "create",
      fields,
    );
    const assigned = await send(A, screen, "assign", {}, submission);
    await assert.rejects(
      send(B, screen, "resolve", {}, assigned),
      (e) => e.getStatus() === 403,
    );
    await send(A, screen, "resolve", {}, assigned);
  }
  console.log(
    "PASS configuration, catalog, templates, backup, privacy and independent policies",
  );
  let v = await send(user, "violations", "create", {
    productId: product,
    type: "Khác",
    evidence: "Test",
  });
  for (const [screen, , , sql] of caseQueueSpecs()) {
    const counts = await ctx.tx(A, (c) => c.query(sql, [A]));
    if (screen === "violations") assert.equal(counts.rows[0].pending, 1);
  }
  assert.equal((await api.mine(B)).rows.length, 0);
  v = await send(A, "violations", "assign", {}, v);
  await send(A, "violations", "revoke", {}, v);
  assert.equal(
    (await db.query("SELECT status FROM enab.product")).rows[0].status,
    "stopped",
  );
  console.log("PASS independent publishing, member dashboard, product recall");
  let i = await send(A, "b2b-invitations", "create", {
    shopId: shop,
    basis: "Test",
    expiresAt: now(),
  });
  await send(user, "b2b-invitations", "accept", {}, i);
  let c = await send(user, "b2b-commitments", "create", {
    assessmentId: assessment,
    version: "v1",
    signature: "Evidence",
    expiresAt: now(),
    agreement: true,
  });
  const b2b = new B2BService(ctx);
  await assert.rejects(
    b2b.gate(A, assessment, {
      gate: "commitment",
      result: "pass",
      evidence: "test evidence",
      revision: 0,
      requestKey: id(),
    }),
    /cam kết đã ký/,
  );
  await assert.rejects(
    b2b.grant(A, {
      assessmentId: assessment,
      policyId: id(),
      expiresAt: now(),
      reason: "pilot test",
      requestKey: id(),
    }),
    /chưa được duyệt/,
  );
  await send(A, "b2b-commitments", "approve", {}, c);
  assert.equal(
    (await db.query("SELECT gates FROM enab.b2b_assessment")).rows[0].gates
      .commitment.result,
    "pass",
  );
  let review = await send(user, "b2b-review-cases", "create", {
    grantId: grant,
    type: "Tái đánh giá",
    evidence: "Test",
  });
  review = await send(A, "b2b-review-cases", "assign", {}, review);
  await send(A, "b2b-review-cases", "resolve", { decision: "Hạn chế" }, review);
  assert.equal(
    (await db.query("SELECT status FROM enab.b2b_grant")).rows[0].status,
    "restricted",
  );
  let r = await send(user, "b2b-review-cases", "create", {
    grantId: grant,
    type: "Tự nguyện dừng",
    evidence: "Test",
  });
  r = await send(A, "b2b-review-cases", "assign", {}, r);
  await send(A, "b2b-review-cases", "resolve", { decision: "Tạm dừng" }, r);
  assert.equal(
    (await db.query("SELECT status FROM enab.b2b_grant")).rows[0].status,
    "suspended",
  );
  console.log(
    "PASS B2B invitation, signed commitment, voluntary pause and grant transition",
  );
  let x = await send(user, "beneficiaries", "create", {
    claimId: claim,
    version: "v1",
    agreement: true,
    expiresAt: now(),
  });
  x = await send(A, "beneficiaries", "approve", {}, x);
  assert.equal((await admin.list(A, "beneficiaries", {})).total, 1);
  const impactCount = async (expected) => {
    const date = (await db.query("SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS day")).rows[0].day;
    const report = await send(A, "impact-report", "create", {
      from: date, to: date, method: "Daily",
    });
    const row = (await admin.list(A, "impact-report", {})).items.find(r => r.id === report.id);
    assert.equal(row.summary, expected + " chủ thể đã xác minh và đồng thuận tại thời điểm tổng hợp");
  };
  await impactCount(1);
  await send(user, "beneficiaries", "withdraw", {}, x);
  await impactCount(0);
  assert.equal((await admin.list(A, "beneficiaries", {})).total, 0);
  for (const screen of ["impact-report", "ops-report"]) {
    const report = await send(A, screen, "create", {
      from: "2026-01-01",
      to: "2026-12-31",
      method: "Monthly",
    });
    await send(B, screen, "publish", {}, report);
  }
  console.log("PASS claim consent withdrawal and aggregate reports");
  stage = "visits";
  const session = id();
  await admin.access(A, { session, expires: now() });
  const visit = (await admin.list(B, "sessions", {})).items[0];
  const revoked = async () =>
    (
      await db.query("SELECT enab.admin_session_revoked($1) AS denied", [
        session,
      ])
    ).rows[0].denied;
  await db.query("SELECT set_config('enab.actor_id','',true)");
  assert.equal(await revoked(), false);
  await send(B, "sessions", "revoke", {}, visit);
  await db.query("SELECT set_config('enab.actor_id','',true)");
  assert.equal(await revoked(), true);
  assert.equal(
    (await db.query("SELECT id FROM enab.admin_visit")).rows.length,
    0,
  );
  await assert.rejects(send(A, "community-accounts", "lock", {}, { id: A, revision: 0 }));
  await send(A, "community-accounts", "lock", {}, { id: user, revision: 0 });
  await assert.rejects(
    send(B, "community-accounts", "activate", {}, { id: user, revision: 0 }),
    (e) => e.getStatus() === 409,
  );
  assert.equal(
    (await admin.list(A, "community-accounts", {})).items[0].status,
    "locked",
  );
  await assert.rejects(
    ctx.tx(user, (c) =>
      communityCommand(c, user, id(), { method: "react" }, async () => true),
    ),
    (e) => e.getStatus() === 403,
  );
  await send(
    A,
    "community-accounts",
    "activate",
    {},
    { id: user, revision: 1 },
  );
  assert.equal(
    (await admin.list(A, "community-accounts", {})).items[0].status,
    "active",
  );
  stage = "sandbox";
  const result = await trial.run(A, {
    revision: 0,
    event: { type: "start", tag: "pwd", donations: true },
  });
  assert.equal(result.revision, 1);
  assert.equal((await trial.run(B)).revision, 0);
  await assert.rejects(trial.run(user));
  await db.exec("ROLLBACK");
  assert.equal(
    (await db.query("SELECT to_regclass('enab.admin_case') AS t")).rows[0].t,
    null,
  );
  console.log(
    "PASS session revoke, community block, isolated trial and migration rollback",
  );
};
main()
  .catch((e) => {
    console.error(
      stage,
      e.message,
      e.code,
      e.position,
      e.stack?.split("\n").slice(0, 5),
    );
    process.exitCode = 1;
  })
  .finally(() => db.close());
