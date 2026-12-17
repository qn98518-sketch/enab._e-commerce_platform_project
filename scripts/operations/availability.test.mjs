import { probe, report } from "./availability.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

test("outage, duplicate failures and missing minutes are counted separately", () => {
  const ok = { home: true, catalog: true };
  const sample = [
    { ...ok, site: "a", minute: 1 },
    { ...ok, site: "b", minute: 1 },
    { ...ok, site: "a", minute: 2, catalog: false },
    { ...ok, site: "a", minute: 2 },
    { ...ok, site: "a", minute: 3 },
  ];
  assert.deepEqual(report(sample, 1, 4, ["a", "b"]), {
    good: 1,
    failed: 1,
    missing: 1,
    measured: 2,
    percent: 50,
  });
  assert.equal(report([], 1, 4, ["a", "b"]).percent, null);
});
test("rejects error HTML and an empty success response", async () => {
  const r = await probe("http://localhost", "hq", async (url) =>
    url.pathname === "/"
      ? new Response("error")
      : Response.json({ success: true, data: [] }),
  );
  assert.equal(r.home, false);
  assert.equal(r.catalog, false);
});
