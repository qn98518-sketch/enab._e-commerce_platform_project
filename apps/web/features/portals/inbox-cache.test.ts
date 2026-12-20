import assert from "node:assert/strict";
import { test } from "node:test";
import { createInboxCache } from "./inbox-cache";

test("inbox snapshots are account-scoped, bounded, expire, and cannot return after session invalidation", () => {
  const cache = createInboxCache(2, 30_000);
  cache.set("buyer-a:threads", ["private-a"], cache.generation, 100);
  assert.equal(cache.get("buyer-b:threads", 101), undefined);
  assert.deepEqual(cache.get("buyer-a:threads", 101), ["private-a"]);
  cache.set("buyer-a:chat-1", ["one"], cache.generation, 200);
  cache.set("buyer-a:chat-2", ["two"], cache.generation, 300);
  assert.equal(cache.get("buyer-a:threads", 301), undefined);
  assert.equal(cache.get("buyer-a:chat-1", 30_200), undefined);
  const beforeLogout = cache.generation;
  cache.clear();
  cache.set("buyer-a:chat-2", ["late response"], beforeLogout, 400);
  assert.equal(cache.get("buyer-a:chat-2", 401), undefined);
});
