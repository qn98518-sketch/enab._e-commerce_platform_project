import assert from "node:assert/strict";
import test from "node:test";
import { verificationRequest, VerificationRequestError } from "./api";

test("verification client retains field errors and ignores malformed issues", async () => {
  const previousFetch = globalThis.fetch,
    previousBase = process.env.NEXT_PUBLIC_API_BASE;
  try {
    process.env.NEXT_PUBLIC_API_BASE = "http://audit.invalid";
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          message: "Dữ liệu không hợp lệ.",
          fields: [
            { field: "reason", message: "Vui lòng nhập lý do." },
            null,
            { field: 5, message: "invalid" },
          ],
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    await assert.rejects(
      () => verificationRequest("/reports", "POST", { reason: "   " }, false),
      (error) => {
        assert.ok(error instanceof VerificationRequestError);
        assert.equal(error.status, 400);
        assert.deepEqual(error.fields, [
          { field: "reason", message: "Vui lòng nhập lý do." },
        ]);
        return true;
      },
    );
    globalThis.fetch = async () => {
      throw new TypeError("offline");
    };
    await assert.rejects(
      () => verificationRequest("/reports", "POST", {}, false),
      /Thông tin đã nhập được giữ/,
    );
  } finally {
    globalThis.fetch = previousFetch;
    if (previousBase === undefined) delete process.env.NEXT_PUBLIC_API_BASE;
    else process.env.NEXT_PUBLIC_API_BASE = previousBase;
  }
});
