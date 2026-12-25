import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { Pool } from "pg";
import {
  validEvidenceContent,
  verificationController,
} from "../src/verification";

const evidenceId = "00000000-0000-4000-8000-000000000001";
const actorId = "00000000-0000-4000-8000-000000000010";
const pdfBytes = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n", "latin1");
const pngBytes = Buffer.from([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82,
]);
const jpegBytes = Buffer.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70]);

function createController(query: Pool["query"]) {
  const Controller = verificationController({ query } as unknown as Pool);
  return new Controller();
}

test("validEvidenceContent accepts valid PDF/PNG/JPEG and rejects mismatched, empty, oversized or HTML payloads", () => {
  assert.equal(validEvidenceContent("application/pdf", pdfBytes), true);
  assert.equal(validEvidenceContent("image/png", pngBytes), true);
  assert.equal(validEvidenceContent("image/jpeg", jpegBytes), true);

  assert.equal(validEvidenceContent("application/pdf", pngBytes), false);
  assert.equal(validEvidenceContent("image/png", jpegBytes), false);
  assert.equal(validEvidenceContent("image/jpeg", pdfBytes), false);
  assert.equal(
    validEvidenceContent("text/html", Buffer.from("<html></html>")),
    false,
  );
  assert.equal(
    validEvidenceContent("application/octet-stream", pdfBytes),
    false,
  );
  assert.equal(
    validEvidenceContent("application/pdf", Buffer.alloc(0)),
    false,
  );
  assert.equal(
    validEvidenceContent(
      "application/pdf",
      Buffer.concat([pdfBytes, Buffer.alloc(2_097_152)]),
    ),
    false,
  );
});

test("verification download serves PDF, PNG and JPEG with validated MIME, attachment, nosniff, no-store and ownership/reviewer SQL guard", async () => {
  const cases = [
    {
      mime: "application/pdf",
      fileName: "giấy phép chứng nhận.pdf",
      body: pdfBytes,
    },
    { mime: "image/png", fileName: "anh-bang-chung.png", body: pngBytes },
    { mime: "image/jpeg", fileName: "ho-so.jpg", body: jpegBytes },
  ] as const;

  for (const item of cases) {
    let executedSql = "";
    let executedParams: unknown[] = [];
    const controller = createController((async (sql: string, params: unknown[]) => {
      executedSql = sql;
      executedParams = params;
      return {
        rows: [
          {
            id: evidenceId,
            file_name: item.fileName,
            mime_type: item.mime,
            body: item.body,
          },
        ],
      };
    }) as unknown as Pool["query"]);

    const headers = new Headers();
    let sentBody: Buffer | undefined;
    await controller.download(
      { auth: { id: actorId } } as never,
      evidenceId,
      {
        setHeader(k: string, v: string) {
          headers.set(k, v);
        },
        send(data: Buffer) {
          sentBody = data;
          return data;
        },
      },
    );

    assert.deepEqual(executedParams, [evidenceId, actorId]);
    assert.match(executedSql, /e\.owner_id=\$2/);
    assert.match(executedSql, /enab\.has_permission\(\$2,'claim\.review',NULL\)/);
    assert.match(
      executedSql,
      /c\.assigned_to=\$2 AND c\.submitted_by<>\$2 AND s\.owner_id<>\$2/,
    );
    assert.match(executedSql, /t\.assigned_to=\$2 AND t\.requester_id<>\$2/);
    assert.equal(headers.get("content-type"), item.mime);
    assert.equal(headers.get("x-content-type-options"), "nosniff");
    assert.equal(headers.get("cache-control"), "no-store");
    assert.equal(
      headers.get("content-disposition"),
      `attachment; filename*=UTF-8''${encodeURIComponent(item.fileName)}`,
    );
    assert.deepEqual(sentBody, item.body);
  }
});

test("verification download denies unauthorized users with 404 before setting headers or sending bytes", async () => {
  const controller = createController((async () => ({
    rows: [],
  })) as unknown as Pool["query"]);

  await assert.rejects(
    () =>
      controller.download(
        { auth: { id: actorId } } as never,
        evidenceId,
        {
          setHeader() {
            throw new Error("must not set headers on denied download");
          },
          send() {
            throw new Error("must not send body on denied download");
          },
        },
      ),
    NotFoundException,
  );
});

test("verification download fails closed with 503 if stored MIME or file bytes are tampered", async () => {
  const badRows = [
    {
      file_name: "evil.html",
      mime_type: "text/html",
      body: Buffer.from("<script>alert(1)</script>"),
    },
    {
      file_name: "unknown.bin",
      mime_type: "application/octet-stream",
      body: pdfBytes,
    },
    {
      file_name: "fake.pdf",
      mime_type: "application/pdf",
      body: Buffer.from("<html>not-a-pdf</html>"),
    },
  ];
  for (const row of badRows) {
    const controller = createController((async () => ({
      rows: [{ id: evidenceId, ...row }],
    })) as unknown as Pool["query"]);

    await assert.rejects(
      () =>
        controller.download(
          { auth: { id: actorId } } as never,
          evidenceId,
          {
            setHeader() {
              throw new Error("must not set headers on invalid evidence");
            },
            send() {
              throw new Error("must not send invalid evidence");
            },
          },
        ),
      ServiceUnavailableException,
    );
  }
});

test("B01: withdrawing a pending claim transitions it to revoked so new claims are not deadlocked; closed claims reject withdraw", async () => {
  const executed: string[] = [];
  const makePool = (row: { id: string; status: string; withdrawn_at: string | null } | null) =>
    ({
      connect: async () => ({
        async query(sql: string) {
          executed.push(sql);
          if (sql.includes("FROM enab.account WHERE id=$1"))
            return { rows: [{ id: actorId }], rowCount: 1 };
          if (sql.includes("FROM enab.claim c JOIN enab.shop"))
            return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
          if (sql.includes("FROM enab.content"))
            return { rows: [{ id: evidenceId, version: 1 }], rowCount: 1 };
          return { rows: [], rowCount: 1 };
        },
        release() {},
      }),
    }) as unknown as Pool;

  const PendingController = verificationController(
    makePool({ id: evidenceId, status: "submitted", withdrawn_at: null }),
  );
  await new PendingController().withdraw(
    { auth: { id: actorId } } as never,
    evidenceId,
  );
  assert.equal(
    executed.some((s) =>
      s.includes("UPDATE enab.claim SET status='revoked',withdrawn_at=clock_timestamp()"),
    ),
    true,
  );

  const ClosedController = verificationController(
    makePool({ id: evidenceId, status: "rejected", withdrawn_at: null }),
  );
  await assert.rejects(
    () =>
      new ClosedController().withdraw(
        { auth: { id: actorId } } as never,
        evidenceId,
      ),
    ConflictException,
  );
});

test("B01: reviewer cannot approve a claim whose consent was withdrawn", async () => {
  const reviewerId = "00000000-0000-4000-8000-000000000020";
  const ownerId = "00000000-0000-4000-8000-000000000021";
  const updates: string[] = [];
  const pool = {
    connect: async () => ({
      async query(sql: string) {
        if (sql.startsWith("UPDATE")) updates.push(sql);
        if (sql.includes("FROM enab.account WHERE id=$1"))
          return { rows: [{ id: reviewerId }], rowCount: 1 };
        if (sql.includes("enab.has_permission"))
          return { rows: [{ ok: true }], rowCount: 1 };
        if (sql.includes("FROM enab.claim c JOIN enab.shop"))
          return {
            rows: [
              {
                id: evidenceId,
                shop_id: actorId,
                owner_id: ownerId,
                submitted_by: ownerId,
                assigned_to: reviewerId,
                status: "submitted",
                kind: "owned",
                sku_id: null,
                withdrawn_at: "2026-12-19T10:00:00Z",
              },
            ],
            rowCount: 1,
          };
        return { rows: [], rowCount: 0 };
      },
      release() {},
    }),
  } as unknown as Pool;

  const Controller = verificationController(pool);
  await assert.rejects(
    () =>
      new Controller().review(
        { auth: { id: reviewerId } } as never,
        evidenceId,
        {
          decision: "approved",
          reason: "Test approve",
          validUntil: "2027-12-19T00:00:00Z",
        },
      ),
    ConflictException,
  );
  assert.deepEqual(updates, []);
});

test("B03: review queue prioritizes pending claims/reports ahead of active approved claims and excludes expired/withdrawn approvals", async () => {
  const queries: string[] = [];
  const pool = {
    async query(sql: string) {
      queries.push(sql);
      if (sql.includes("enab.has_permission"))
        return { rows: [{ ok: true }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Pool;

  const Controller = verificationController(pool);
  await new Controller().queue({ auth: { id: actorId } } as never);
  const claimsSql = queries.find((q) => q.includes("FROM enab.claim c JOIN enab.shop"));
  const assignmentsSql = queries.find((q) => q.includes("AS priority"));
  assert.ok(claimsSql);
  assert.match(claimsSql, /c\.withdrawn_at IS NULL AND c\.valid_until>clock_timestamp\(\)/);
  assert.match(claimsSql, /ORDER BY \(CASE WHEN c\.status='approved' THEN 1 ELSE 0 END\)/);
  assert.ok(assignmentsSql);
  assert.match(assignmentsSql, /ORDER BY priority,"createdAt",id LIMIT 200/);
});
