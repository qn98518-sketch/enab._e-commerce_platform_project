import assert from "node:assert/strict";
import test from "node:test";
import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import { requestFailure } from "../src/runtime-errors";
test("HTTP validation and permission errors retain their status and field errors", () => {
  const body = {
    message: "Invalid input",
    fields: [{ field: "reason", message: "Required" }],
  };
  assert.deepEqual(requestFailure(new BadRequestException(body)), {
    status: 400,
    body,
  });
  assert.equal(requestFailure(new ForbiddenException()).status, 403);
  assert.equal(requestFailure(new UnauthorizedException()).status, 401);
});
test("database DNS, connection and pool failures return safe retryable 503", () => {
  for (const code of [
    "EAI_AGAIN",
    "ENOTFOUND",
    "ETIMEDOUT",
    "ECONNRESET",
    "53300",
    "08006",
    "57P01",
  ]) {
    const result = requestFailure({
      message: "Query with PRIVATE parameter",
      cause: { code, message: "PRIVATE hostname" },
    });
    assert.equal(result.status, 503);
    assert.equal(JSON.stringify(result).includes("PRIVATE"), false);
  }
  assert.equal(
    requestFailure(new Error("timeout exceeded when trying to connect")).status,
    503,
  );
  assert.equal(
    requestFailure({
      code: "XX000",
      message: "MaxClientsInSessionMode: max clients reached",
    }).status,
    503,
  );
});
test("unexpected failures never expose SQL, parameters or credentials", () => {
  const result = requestFailure(new Error("PRIVATE credential"));
  assert.equal(result.status, 500);
  assert.equal(JSON.stringify(result).includes("PRIVATE"), false);
});
