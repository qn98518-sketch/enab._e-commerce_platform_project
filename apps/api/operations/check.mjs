import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
const spec = JSON.parse(readFileSync("apps/api/operations/spec.json"));
const proc = spawn(
  process.execPath,
  ["--import", "tsx", "apps/api/operations/server.ts"],
  {
    env: {
      ...process.env,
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
    if (Object.keys(keys).length === 11) break;
  }
  assert.equal(Object.keys(keys).length, 11);
  await call("workspace", "", undefined, 401);
  await call("login", "", { key: "invalid" }, 401);
  for (const g of spec.groups) {
    if (process.argv[2] && process.argv[2] !== g.id) continue;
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
}
