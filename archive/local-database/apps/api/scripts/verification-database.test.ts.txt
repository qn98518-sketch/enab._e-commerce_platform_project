import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "dotenv";
import { Pool } from "pg";
import {
  publicVerificationController,
  verificationController,
} from "../src/verification";
import type { AuthRequest } from "../src/auth-context";
async function main() {
  const env = parse(readFileSync(resolve(__dirname, "../.env.local-postgres"))),
    url = new URL(env.DATABASE_ADMIN_URL);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.port, "55432");
  assert.equal(url.pathname, "/enab_local");
  const pool = new Pool({ connectionString: url.toString(), max: 1 }),
    c = await pool.connect();
  const seller = randomUUID(),
    other = randomUUID(),
    reviewer = randomUUID(),
    reviewer2 = randomUUID(),
    dispatcher = randomUUID(),
    buyer = randomUUID();
  try {
    await c.query("BEGIN");
    const migrate = (name: string) =>
      c.query(
        readFileSync(
          resolve(__dirname, "../../../enab_GD1_v2.1/" + name),
          "utf8",
        ).replace(/^(BEGIN;|COMMIT;|REVOKE .*)$/gm, ""),
      );
    await migrate("account_features.sql");
    await migrate("verification_features.sql");
    await migrate("verification_assignment.sql");
    for (const id of [seller, other, reviewer, reviewer2, dispatcher, buyer])
      await c.query(
        "INSERT INTO enab.account(id,auth_subject,email,display_name) VALUES($1::uuid,$1::text,$2,'Verification fixture')",
        [id, id + "@example.test"],
      );
    for (const [id, role] of [
      [reviewer2, "verification_officer"],
      [dispatcher, "admin"],
    ])
      await c.query(
        "INSERT INTO enab.account_roles(user_id,role_code,granted_by,reason) VALUES($1,$2,$3,'Isolated assignment test')",
        [id, role, seller],
      );
    for (const role of ["verification_officer", "moderator"])
      await c.query(
        "INSERT INTO enab.account_roles(user_id,role_code,granted_by,reason) VALUES($1,$2,$3,'Isolated test')",
        [reviewer, role, seller],
      );
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [reviewer]);
    async function fixture(owner: string, organization: boolean) {
      const application = (
        await c.query(
          `INSERT INTO enab.application(applicant_id,subject_type,legal_name,organization_name,registration_ref,status,reviewed_by) VALUES($1,$2,'Fixture',$3,$4,'approved',$5) RETURNING id`,
          [
            owner,
            organization ? "organization" : "individual",
            organization ? "Fixture organization" : null,
            organization ? "TEST-REG" : null,
            reviewer,
          ],
        )
      ).rows[0].id;
      const shop = (
        await c.query(
          "INSERT INTO enab.shop(owner_id,application_id,name,status) VALUES($1,$2,'Verification fixture','active') RETURNING id",
          [owner, application],
        )
      ).rows[0].id;
      const category = (
        await c.query(
          "INSERT INTO enab.category(name) VALUES('Fixture') RETURNING id",
        )
      ).rows[0].id;
      const product = (
        await c.query(
          "INSERT INTO enab.product(shop_id,category_id,status,published_at) VALUES($1,$2,'live',now()) RETURNING id",
          [shop, category],
        )
      ).rows[0].id;
      const listing = (
        await c.query(
          "INSERT INTO enab.listing(product_id,version,title,description,status,created_by) VALUES($1,1,'Fixture product','Fixture description','draft',$2) RETURNING id",
          [product, owner],
        )
      ).rows[0].id;
      await c.query(
        "INSERT INTO enab.listing_image(listing_id,position,object_key,alt) VALUES($1,0,'/logo.svg','Fixture')",
        [listing],
      );
      const skus = [];
      for (let i = 0; i < 2; i++)
        skus.push(
          (
            await c.query(
              "INSERT INTO enab.sku(product_id,shop_id,code,price,stock) VALUES($1,$2,$3,100,1) RETURNING id",
              [product, shop, "F-" + i],
            )
          ).rows[0].id,
        );
      await c.query(
        "UPDATE enab.listing SET status='approved',reviewed_by=$2 WHERE id=$1",
        [listing, reviewer],
      );
      return { shop, skus };
    }
    const own = await fixture(seller, true),
      foreign = await fixture(other, false);
    await c.query("SET LOCAL ROLE enab_app");
    let queue = Promise.resolve();
    const query = (text: string, args?: unknown[]) => {
      const p = queue.then(() => c.query(text, args));
      queue = p.then(
        () => {},
        () => {},
      );
      return p;
    };
    const adapter = {
      query,
      connect: async () => ({
        query: (text: string, args?: unknown[]) =>
          query(
            text === "BEGIN"
              ? "SAVEPOINT operation"
              : text === "COMMIT"
                ? "RELEASE SAVEPOINT operation"
                : text === "ROLLBACK"
                  ? "ROLLBACK TO SAVEPOINT operation"
                  : text,
            args,
          ),
        release: () => {},
      }),
    } as unknown as Pool;
    const service = new (verificationController(adapter))(),
      publicService = new (publicVerificationController(adapter))();
    const req = (id: string = seller) => ({ auth: { id } }) as AuthRequest;
    const rejected = async (work: () => Promise<unknown>, status: number) =>
      assert.rejects(
        work,
        (e: unknown) =>
          (e as { getStatus?: () => number }).getStatus?.() === status,
      );
    const image =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jmN8AAAAASUVORK5CYII=";
    const evidence = await service.upload(req(), {
      purpose: "claim",
      name: "proof.png",
      mime: "image/png",
      base64: image,
    });
    const downloadHeaders: Record<string, string> = {};
    const downloaded = await service.download(req(), evidence.id, {
      setHeader: (key, value) => {
        downloadHeaders[key] = value;
      },
      send: (body) => body,
    });
    assert.deepEqual(downloaded, Buffer.from(image, "base64"));
    assert.ok(downloadHeaders["Content-Disposition"].includes("proof.png"));
    assert.equal(downloadHeaders["X-Content-Type-Options"], "nosniff");
    const otherEvidence = await service.upload(req(other), {
      purpose: "claim",
      name: "proof.png",
      mime: "image/png",
      base64: image,
    });
    await rejected(
      () =>
        service.upload(req(), {
          purpose: "claim",
          name: "x.html",
          mime: "image/png",
          base64: Buffer.from("<script>bad</script>").toString("base64"),
        }),
      400,
    );
    await rejected(
      () =>
        service.download(req(buyer), evidence.id, {
          setHeader: () => {},
          send: () => {},
        }),
      404,
    );
    const download = (actor: string, id: string) =>
      service.download(req(actor), id, {
        setHeader: () => {},
        send: (body) => body,
      });
    // An officer cannot read unattached proof or dispatch-only accounts' files.
    await rejected(() => download(reviewer, evidence.id), 404);
    await rejected(() => download(dispatcher, evidence.id), 404);
    const assign = (
      id: string,
      assigneeId: string | null = reviewer,
      type = "claim",
      expectedAssigneeId: string | null = null,
    ) =>
      service.assign(req(dispatcher), type, id, {
        assigneeId,
        expectedAssigneeId,
        reason: "Independent assignment test",
      });
    const data = await service.seller(req(), own.shop),
      policy = data.policy!;
    const submission = (
      kind = "owned",
      overrides: Record<string, unknown> = {},
    ) => ({
      requestId: randomUUID(),
      shopId: own.shop,
      kind,
      skuId: kind === "made" ? own.skus[0] : null,
      evidenceId: evidence.id,
      summary: "Reviewed activity without personal documents",
      publishConsent: true,
      contentId: policy.id,
      ...overrides,
    });
    await rejected(() => service.seller(req(other), own.shop), 403);
    await rejected(() => service.submit(req(other), submission("owned")), 403);
    await rejected(
      () =>
        service.submit(req(), submission("made", { skuId: foreign.skus[0] })),
      400,
    );
    await rejected(
      () =>
        service.submit(
          req(),
          submission("owned", { evidenceId: otherEvidence.id }),
        ),
      400,
    );
    await rejected(
      () =>
        service.submit(
          req(other),
          submission("inclusive", {
            shopId: foreign.shop,
            evidenceId: otherEvidence.id,
          }),
        ),
      400,
    );
    const ownedBody = submission(),
      owned = await service.submit(req(), ownedBody);
    assert.equal((await service.submit(req(), ownedBody)).id, owned.id);
    const visible = async (id: string) =>
      (await publicService.publicData()).claims.some((x) => x.id === id);
    assert.equal(await visible(owned.id), false);
    await rejected(
      () =>
        service.review(req(buyer), owned.id, {
          decision: "approved",
          reason: "No permission",
          validUntil: new Date(Date.now() + 86400000).toISOString(),
        }),
      403,
    );
    const approve = async (id: string, extra: Record<string, unknown> = {}) => {
      await assign(id);
      return service.review(req(reviewer), id, {
        decision: "approved",
        reason: "Evidence checked independently",
        validUntil: new Date(Date.now() + 86400000).toISOString(),
        ...extra,
      });
    };
    await rejected(
      () =>
        service.assign(req(reviewer), "claim", owned.id, {
          assigneeId: reviewer,
          expectedAssigneeId: null,
          reason: "Cannot self assign",
        }),
      403,
    );
    await rejected(() => assign(owned.id, seller), 400);
    await rejected(() => assign(owned.id, buyer), 400);
    await rejected(
      () =>
        service.review(req(dispatcher), owned.id, {
          decision: "approved",
          reason: "Dispatch is not review",
          validUntil: new Date(Date.now() + 86400000).toISOString(),
        }),
      403,
    );
    assert.equal((await service.queue(req(reviewer))).claims.length, 0);
    const dispatchQueue = await service.queue(req(dispatcher));
    assert.ok(dispatchQueue.assignments.some((t) => t.id === owned.id));
    assert.equal(dispatchQueue.claims.length, 0);
    assert.equal(
      JSON.stringify(dispatchQueue.assignments).includes(evidence.id),
      false,
    );
    assert.equal(
      JSON.stringify(dispatchQueue.assignments).includes(ownedBody.summary),
      false,
    );
    await approve(owned.id);
    assert.deepEqual(
      await download(reviewer, evidence.id),
      Buffer.from(image, "base64"),
    );
    await rejected(() => download(reviewer2, evidence.id), 404);
    assert.equal(
      (await service.queue(req(reviewer2))).claims.some(
        (c) => c.id === owned.id,
      ),
      false,
    );
    await rejected(
      () =>
        service.review(req(reviewer2), owned.id, {
          decision: "revoked",
          reason: "Not assigned",
        }),
      403,
    );
    await assign(owned.id, reviewer2, "claim", reviewer);
    await rejected(() => assign(owned.id, reviewer, "claim", reviewer), 409);
    await rejected(() => download(reviewer, evidence.id), 404);
    assert.deepEqual(
      await download(reviewer2, evidence.id),
      Buffer.from(image, "base64"),
    );
    await assign(owned.id, reviewer, "claim", reviewer2);
    await c.query("RESET ROLE");
    await c.query(
      "UPDATE enab.account_roles SET revoked_at=clock_timestamp(),revoked_by=$2,revoke_reason='Audit revocation' WHERE user_id=$1 AND role_code='verification_officer'",
      [reviewer, dispatcher],
    );
    await c.query("SET LOCAL ROLE enab_app");
    await rejected(() => download(reviewer, evidence.id), 404);
    await rejected(() => service.queue(req(reviewer)), 403);
    await rejected(
      () =>
        service.review(req(reviewer), owned.id, {
          decision: "revoked",
          reason: "Revoked permission",
        }),
      403,
    );
    await c.query("RESET ROLE");
    await c.query(
      "INSERT INTO enab.account_roles(user_id,role_code,granted_by,reason) VALUES($1,'verification_officer',$2,'New independent grant after revocation')",
      [reviewer, dispatcher],
    );
    await c.query("SET LOCAL ROLE enab_app");
    assert.equal(await visible(owned.id), true);
    const made = await service.submit(req(), submission("made"));
    await approve(made.id);
    assert.equal(
      (
        await c.query("SELECT made FROM enab.catalog WHERE id=$1", [
          own.skus[0],
        ])
      ).rows[0].made,
      true,
    );
    assert.equal(
      (
        await c.query("SELECT made FROM enab.catalog WHERE id=$1", [
          own.skus[1],
        ])
      ).rows[0].made,
      false,
    );
    const benefit = await service.submit(req(), submission("benefit"));
    await assign(benefit.id);
    await service.review(req(reviewer), benefit.id, {
      decision: "rejected",
      reason: "Evidence insufficient",
    });
    assert.equal(await visible(benefit.id), false);
    assert.equal(await visible(owned.id), true);
    assert.equal(await visible(made.id), true);
    const inclusive = await service.submit(
      req(),
      submission("inclusive", { publishConsent: false }),
    );
    await approve(inclusive.id);
    assert.equal(await visible(inclusive.id), false);
    await service.consent(req(), inclusive.id, {
      contentId: policy.id,
      accepted: true,
    });
    assert.equal(await visible(inclusive.id), true);
    await service.withdraw(req(), inclusive.id);
    assert.equal(await visible(inclusive.id), false);
    assert.equal(await visible(owned.id), true);
    await rejected(
      () =>
        service.consent(req(), inclusive.id, {
          contentId: policy.id,
          accepted: true,
        }),
      409,
    );
    const reportBody = {
      requestId: randomUUID(),
      targetType: "claim",
      targetId: owned.id,
      reason: "Check the public statement",
      evidenceId: null,
    };
    const report = await service.report(req(buyer), reportBody);
    const reportEvidence = await service.upload(req(buyer), {
      purpose: "report",
      name: "report.png",
      mime: "image/png",
      base64: image,
    });
    const reportWithProof = await service.report(req(buyer), {
      ...reportBody,
      requestId: randomUUID(),
      evidenceId: reportEvidence.id,
    });
    await rejected(() => download(reviewer, reportEvidence.id), 404);
    await assign(reportWithProof.id, reviewer, "report");
    assert.deepEqual(
      await download(reviewer, reportEvidence.id),
      Buffer.from(image, "base64"),
    );
    await rejected(() => download(reviewer2, reportEvidence.id), 404);
    await rejected(
      () => assign(reportWithProof.id, buyer, "report", reviewer),
      400,
    );
    await rejected(
      () => assign(reportWithProof.id, seller, "report", reviewer),
      400,
    );
    await rejected(
      () =>
        service.reviewReport(req(reviewer2), reportWithProof.id, {
          status: "closed",
          resolution: "Not assigned",
        }),
      403,
    );
    await assign(reportWithProof.id, reviewer2, "report", reviewer);
    await rejected(() => download(reviewer, reportEvidence.id), 404);
    await assign(reportWithProof.id, null, "report", reviewer2);
    await rejected(() => download(reviewer2, reportEvidence.id), 404);
    await assign(report.id, reviewer, "report");
    assert.equal((await service.report(req(buyer), reportBody)).id, report.id);
    assert.equal(
      (await service.reports(req(buyer))).some((r) => r.id === report.id),
      true,
    );
    assert.equal(
      (await service.reports(req(other))).some((r) => r.id === report.id),
      false,
    );
    const publicJson = JSON.stringify(await publicService.publicData());
    assert.equal(publicJson.includes(evidence.id), false);
    assert.equal(publicJson.includes(buyer), false);
    assert.equal(publicJson.includes("evidence_ref"), false);
    await service.reviewReport(req(reviewer), report.id, {
      status: "closed",
      resolution: "Checked evidence and notified seller",
    });
    await rejected(() => assign(report.id, reviewer2, "report", reviewer), 409);
    assert.equal(
      (await service.reports(req(buyer))).find((r) => r.id === report.id)
        ?.status,
      "closed",
    );
    await service.review(req(reviewer), made.id, {
      decision: "revoked",
      reason: "Verification withdrawn",
    });
    assert.equal(await visible(made.id), false);
    assert.equal(
      (
        await c.query("SELECT made FROM enab.catalog WHERE id=$1", [
          own.skus[0],
        ])
      ).rows[0].made,
      false,
    );
    const amended = await service.submit(req(), submission("benefit"));
    await approve(amended.id, { summary: "Revised approved activity" });
    assert.equal(await visible(amended.id), false);
    await service.consent(req(), amended.id, {
      contentId: policy.id,
      accepted: true,
    });
    assert.equal(await visible(amended.id), true);
    const replacement = await service.submit(req(), submission("owned"));
    await assign(replacement.id);
    await service.review(req(reviewer), replacement.id, {
      decision: "needs_info",
      reason: "Add more evidence",
    });
    const replacement2 = await service.submit(req(), submission("owned"));
    assert.equal(
      (await service.seller(req(), own.shop)).claims.find(
        (x) => x.id === replacement.id,
      )?.status,
      "revoked",
    );
    assert.equal(await visible(owned.id), true);
    await approve(replacement2.id);
    assert.equal(await visible(owned.id), false);
    assert.equal(await visible(replacement2.id), true);
    await c.query("RESET ROLE");
    await c.query(
      "INSERT INTO enab.account_roles(user_id,role_code,granted_by,reason) VALUES($1,'verification_officer',$2,'Isolated self review check')",
      [seller, reviewer],
    );
    await c.query("SET LOCAL ROLE enab_app");
    const self = await service.submit(req(), submission("verified"));
    await rejected(() => assign(self.id, seller), 400);
    await rejected(
      () =>
        service.review(req(), self.id, {
          decision: "approved",
          reason: "Self approval",
          validUntil: new Date(Date.now() + 86400000).toISOString(),
        }),
      403,
    );
    await c.query("RESET ROLE");
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [reviewer]);
    await c.query(
      `INSERT INTO enab.claim(shop_id,sku_id,kind,status,evidence_ref,public_summary,submitted_by,reviewed_by,consent_version,consent_by,consent_at,valid_from,valid_until) VALUES($1,$2,'made','approved',$3,'Expired fixture',$4,$5,'fixture-v1',$4,now()-interval '3 day',now()-interval '2 day',now()-interval '1 day')`,
      [own.shop, own.skus[1], evidence.id, seller, reviewer],
    );
    await c.query("SET LOCAL ROLE enab_app");
    assert.equal(
      (
        await c.query("SELECT made FROM enab.catalog WHERE id=$1", [
          own.skus[1],
        ])
      ).rows[0].made,
      false,
    );
    await c.query("RESET ROLE");
    assert.equal(
      (
        await c.query(
          "SELECT reason FROM enab.audit_event WHERE entity_id=$1 AND action='claim.approved'",
          [owned.id],
        )
      ).rows[0].reason,
      "Evidence checked independently",
    );
    assert.ok(
      (
        await c.query(
          "SELECT count(*)::int AS n FROM enab.audit_event WHERE entity_id=$1 AND action='verification.assign' AND reason LIKE '%Independent assignment test%'",
          [owned.id],
        )
      ).rows[0].n >= 3,
    );
    await c.query("RESET ROLE");
    await c.query(
      readFileSync(
        resolve(__dirname, "../../../enab_GD1_v2.1/check_2_1.sql"),
        "utf8",
      ).replace(/^(BEGIN;|ROLLBACK;)$/gm, ""),
    );
    console.log(
      "Passed verification integration: exact-SKU scope, ownership, enterprise eligibility, private evidence/reports, pending/rejected/expired/revoked/withdrawn exclusions, independent decisions, self-review rejection, publication consent, amended statements, replacement history and idempotent receipts. All fixtures rolled back.",
    );
  } finally {
    await c.query("ROLLBACK");
    c.release();
    await pool.end();
  }
}
main().catch((e) => {
  console.error("Verification test failed", e.stack);
  process.exitCode = 1;
});
