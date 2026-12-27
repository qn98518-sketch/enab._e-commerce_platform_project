// Hosted B2B service/RLS UAT. Every fixture is rolled back; never forge payout verification.
import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { HttpException } from "@nestjs/common";
import type { Pool } from "pg";
import { createPool } from "../src/database";
import { WorkspaceContext } from "../src/workspace/context";
import { B2BService } from "../src/b2b/service";
const checks: string[] = [],
  skipped: string[] = [];
let stage = "plan",
  database: unknown;
const key = () => ({ requestKey: randomUUID() });
const reason =
  "UAT B2B luôn ROLLBACK, không đặt/giao hàng hoặc chuyển tiền thật.";
const future = (n: number) => new Date(Date.now() + n * 86400000).toISOString();
const denied = (status: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === status;
const pass = (s: string) => {
  checks.push(s);
  console.log("PASS " + s);
};
async function main() {
  if (!process.argv.includes("--run")) {
    console.log(
      JSON.stringify({
        mode: "plan",
        connectionOpened: false,
        writes: "outer ROLLBACK only",
        providers: "never enabled",
        scope:
          "B2B Gate/grant prerequisites; commercial paths only with an existing verified payout account",
      }),
    );
    return;
  }
  const pool = createPool(),
    c = await pool.connect();
  let outer = false;
  const fixtureIds: { table: string; id: string }[] = [];
  try {
    await c.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    outer = true;
    await c.query("SET LOCAL statement_timeout='15s'");
    await c.query("SET LOCAL lock_timeout='3s'");
    assert.equal(
      (await c.query("SELECT current_user AS role")).rows[0].role,
      "enab_app",
    );
    const accounts = (
      await c.query(
        "SELECT id,lower(email) AS email FROM enab.account WHERE lower(email)=ANY($1::text[]) AND status='active' AND closed_at IS NULL AND email_verified_at IS NOT NULL",
        [["qn98518@gmail.com", "quannmth03121@fpt.edu.vn"]],
      )
    ).rows;
    const owner = accounts.find((x) => x.email === "qn98518@gmail.com")?.id,
      reviewer = accounts.find(
        (x) => x.email === "quannmth03121@fpt.edu.vn",
      )?.id;
    assert.ok(owner && reviewer && owner !== reviewer);
    const ordinary = (
      await c.query(
        `SELECT a.id FROM enab.account a WHERE a.status='active' AND a.closed_at IS NULL AND a.email_verified_at IS NOT NULL AND a.id<>ALL($1::uuid[]) AND NOT EXISTS(SELECT FROM enab.account_roles ar JOIN enab.role_permissions rp ON rp.role_code=ar.role_code WHERE ar.user_id=a.id AND ar.revoked_at IS NULL AND (ar.expires_at IS NULL OR ar.expires_at>clock_timestamp()) AND rp.permission_code LIKE 'admin.%') LIMIT 1`,
        [[owner, reviewer]],
      )
    ).rows[0]?.id;
    assert.ok(
      ordinary,
      "Need an existing verified ordinary buyer; never create an account",
    );
    const client = {
      async query(sql: string, args?: unknown[]) {
        if (sql.startsWith("BEGIN")) return c.query("SAVEPOINT b2b_request");
        if (sql === "COMMIT") return c.query("RELEASE SAVEPOINT b2b_request");
        if (sql === "ROLLBACK") {
          await c.query("ROLLBACK TO SAVEPOINT b2b_request");
          return c.query("RELEASE SAVEPOINT b2b_request");
        }
        try {
          return await c.query(sql, args);
        } catch (e) {
          const x = e as {
            code?: string;
            constraint?: string;
            message?: string;
          };
          database = {
            code: x.code,
            constraint: x.constraint,
            permission: x.message?.match(
              /permission denied for (?:table|function|sequence) [\w.]+/,
            )?.[0],
          };
          throw e;
        }
      },
      release() {},
    };
    const runtime = {
      connect: async () => client,
      query: (sql: string, args?: unknown[]) => client.query(sql, args),
    } as unknown as Pool;
    const ctx = new WorkspaceContext(runtime),
      b2b = new B2BService(ctx);
    stage = "prerequisites";
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [owner]);
    const sku = (
      await c.query(
        `SELECT k.id,k.shop_id,k.price,k.stock,k.held,EXISTS(SELECT FROM enab.payout_account p WHERE p.shop_id=s.id AND p.verified_at IS NOT NULL) AS payout_verified FROM enab.sku k JOIN enab.product d ON d.id=k.product_id JOIN enab.shop s ON s.id=k.shop_id JOIN enab.application a ON a.id=s.application_id WHERE s.owner_id=$1 AND s.status='active' AND a.status='approved' AND k.active AND d.status='live' AND k.stock-k.held>=1 AND (a.subject_type='individual' OR (a.authority_until>=current_date AND a.details->>'scope'='sell')) ORDER BY payout_verified DESC,k.id LIMIT 1`,
        [owner],
      )
    ).rows[0];
    assert.ok(
      sku,
      "Need an existing eligible QA shop/SKU; never reactivate a closed shop",
    );
    const nonce = randomUUID().slice(0, 8);
    const policyData = {
      title: "UAT B2B policy " + nonce,
      periodDays: 90,
      minSample: 1,
      minCompletionPct: 0,
      minOnTimePct: 0,
      maxDefectPct: 100,
      minRating: 1,
      maxOpenOrders: 1,
      maxOrderValue: 1000000,
      methodology: reason,
    };
    let policy = await b2b.savePolicy(owner, { data: policyData, ...key() });
    fixtureIds.push({ table: "b2b_policy", id: policy.id });
    let assessment = await b2b.assessment(owner, {
      data: {
        shopId: sku.shop_id,
        capability: "uat-" + nonce,
        skuIds: [sku.id],
        moq: 1,
        maxLot: 1,
        capacity: 1,
        leadDays: 1,
        evidence: reason,
      },
      ...key(),
    });
    fixtureIds.push({ table: "b2b_assessment", id: assessment.id });
    const grantBody = {
      assessmentId: assessment.id,
      policyId: policy.id,
      expiresAt: future(7),
      reason,
      ...key(),
    };
    await assert.rejects(b2b.grant(reviewer, grantBody), denied(409));
    await assert.rejects(
      b2b.gate(owner, assessment.id, {
        gate: "identity",
        result: "pass",
        evidence: reason,
        revision: assessment.revision,
        ...key(),
      }),
      denied(403),
    );
    for (const gate of ["performance", "identity", "capacity", "commitment"]) {
      assessment = await b2b.gate(reviewer, assessment.id, {
        gate,
        result: "pass",
        evidence: reason,
        revision: assessment.revision,
        ...key(),
      });
    }
    await assert.rejects(
      b2b.gate(reviewer, assessment.id, {
        gate: "identity",
        result: "pass",
        evidence: reason,
        revision: 0,
        ...key(),
      }),
      denied(409),
    );
    await assert.rejects(
      b2b.grant(reviewer, { ...grantBody, ...key() }),
      denied(409),
    );
    pass(
      "Shop owner cannot review own Gates; four independent Gates and stale revisions checked; draft policy blocks Pilot",
    );
    stage = "policy-review";
    policy = await b2b.policyAction(owner, policy.id, {
      action: "submit",
      revision: policy.revision,
      reason,
      ...key(),
    });
    await assert.rejects(
      b2b.policyAction(owner, policy.id, {
        action: "approve",
        revision: policy.revision,
        reason,
        ...key(),
      }),
      denied(403),
    );
    policy = await b2b.policyAction(reviewer, policy.id, {
      action: "approve",
      revision: policy.revision,
      reason,
      ...key(),
    });
    await assert.rejects(
      b2b.grant(reviewer, { ...grantBody, ...key() }),
      denied(409),
    );
    // Activation is visible only inside the outer rollback, never retained on Production.
    policy = await b2b.policyAction(owner, policy.id, {
      action: "publish",
      revision: policy.revision,
      reason,
      ...key(),
    });
    assert.equal(policy.status, "active");
    await assert.rejects(
      b2b.grant(owner, { ...grantBody, ...key() }),
      denied(403),
    );
    if (!sku.payout_verified) {
      await assert.rejects(
        b2b.grant(reviewer, { ...grantBody, ...key() }),
        (e: unknown) =>
          denied(409)(e) &&
          String((e as Error).message).includes("tài khoản nhận tiền"),
      );
      const grants = await ctx.tx(
        reviewer,
        async (c) =>
          (
            await c.query(
              "SELECT id FROM enab.b2b_grant WHERE assessment_id=$1",
              [assessment.id],
            )
          ).rows,
      );
      assert.equal(grants.length, 0);
      pass(
        "Pilot remains blocked without a real verified payout account even after policy review and four Gates",
      );
      skipped.push(
        "Positive Pilot/Offer/RFQ/order/hold/cancel needs an existing verified payout account. No fake verification or bank data created.",
      );
    } else {
      stage = "pilot-offer";
      const grant = await b2b.grant(reviewer, { ...grantBody, ...key() });
      fixtureIds.push({ table: "b2b_grant", id: grant.id });
      assert.equal(grant.status, "pilot");
      const offer = await b2b.offer(owner, {
        grantId: grant.id,
        skuId: sku.id,
        price: 10000,
        moq: 1,
        maxLot: 1,
        leadDays: 1,
        ...key(),
      });
      fixtureIds.push({ table: "b2b_offer", id: offer.id });
      await assert.rejects(
        b2b.offerAction(owner, offer.id, {
          action: "approve",
          revision: offer.revision,
          reason,
          ...key(),
        }),
        denied(403),
      );
      await b2b.offerAction(reviewer, offer.id, {
        action: "approve",
        revision: offer.revision,
        reason,
        ...key(),
      });
      stage = "quote";
      const rfq = await b2b.rfq(ordinary, {
        title: "UAT RFQ " + nonce,
        description: reason,
        needs: ["gift"],
        skuId: sku.id,
        quantity: 1,
        deadline: future(5),
        deliveryCity: "UAT không giao hàng",
        ...key(),
      });
      fixtureIds.push({ table: "b2b_rfq", id: rfq.id });
      const quote = await b2b.quote(owner, {
        rfqId: rfq.id,
        offerId: offer.id,
        unitPrice: 10000,
        shipping: 0,
        expiresAt: future(1),
        paymentDueAt: future(2),
        deliveryAt: future(4),
        terms: reason,
        ...key(),
      });
      fixtureIds.push({ table: "b2b_quote", id: quote.id });
      await assert.rejects(
        b2b.respond(owner, quote.id, { action: "accept", reason, ...key() }),
        denied(404),
      );
      stage = "hold-cancel";
      const baseline = (
        await c.query(
          "SELECT stock,held FROM enab.sku WHERE id=$1 FOR UPDATE",
          [sku.id],
        )
      ).rows[0];
      const request = { action: "accept", reason, ...key() };
      const order = await b2b.respond(ordinary, quote.id, request);
      fixtureIds.push({ table: "b2b_order", id: order.id });
      assert.equal(order.status, "unpaid");
      assert.equal(
        (await b2b.respond(ordinary, quote.id, request)).id,
        order.id,
      );
      assert.equal(
        (await c.query("SELECT held FROM enab.sku WHERE id=$1", [sku.id]))
          .rows[0].held,
        baseline.held + 1,
      );
      await b2b.cancel(ordinary, order.id, { reason, ...key() });
      await b2b.cancel(ordinary, order.id, { reason, ...key() });
      assert.deepEqual(
        (await c.query("SELECT stock,held FROM enab.sku WHERE id=$1", [sku.id]))
          .rows[0],
        baseline,
      );
      pass(
        "Independent Pilot/Offer, ordinary RFQ/quote acceptance, one unpaid order on retry and stock release exactly once checked",
      );
      skipped.push(
        "True multi-connection concurrency and scheduled expiry remain separate tests; no real payment/provider was activated.",
      );
    }
    stage = "rollback";
    await c.query("ROLLBACK");
    outer = false;
    await c.query("BEGIN READ ONLY");
    outer = true;
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [reviewer]);
    for (const f of fixtureIds)
      assert.equal(
        (
          await c.query(
            `SELECT count(*)::integer AS n FROM enab.${f.table} WHERE id=$1`,
            [f.id],
          )
        ).rows[0].n,
        0,
      );
    await c.query("ROLLBACK");
    outer = false;
    pass(
      "All B2B fixtures absent after outer rollback; no roles/accounts/bank details created",
    );
    const result = {
      passed: true,
      checks,
      skipped,
      at: new Date().toISOString(),
      scope: "hosted enab_app service/RLS; all business writes rolled back",
    };
    writeFileSync(
      resolve(
        __dirname,
        "../../../../tools/admin-portal/b2b-cloud-result.json",
      ),
      JSON.stringify(result, null, 2),
    );
    console.log(
      JSON.stringify({
        passed: true,
        checks: checks.length,
        skipped: skipped.length,
      }),
    );
  } finally {
    if (outer) await c.query("ROLLBACK").catch(() => {});
    c.release();
    await pool.end();
  }
}
main().catch((e) => {
  const result = {
    passed: false,
    stage,
    checks,
    skipped,
    errorType: e?.constructor?.name,
    status: e instanceof HttpException ? e.getStatus() : undefined,
    database,
    at: new Date().toISOString(),
  };
  writeFileSync(
    resolve(__dirname, "../../../../tools/admin-portal/b2b-cloud-result.json"),
    JSON.stringify(result, null, 2),
  );
  console.error(JSON.stringify(result));
  process.exitCode = 1;
});
