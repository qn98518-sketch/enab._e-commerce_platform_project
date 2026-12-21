import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

// Run the actual browser client with controlled Auth/fetch promises, without a
// browser session or network. This reproduces a shop change during async work.
const source = ts.transpileModule(
  readFileSync(new URL("./api.ts", import.meta.url), "utf8"),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
function harness() {
  const auth = deferred<unknown>(),
    response = deferred<unknown>();
  const location = {
    origin: "https://app.example.invalid",
    pathname: "/seller",
    search: "?shopId=shop-a",
  };
  const account = { id: "actor-a", shops: [{ id: "shop-a" }] };
  const calls: URL[] = [];
  const exports: {
    workspaceRequest?: <T>(path: string, init?: RequestInit) => Promise<T>;
  } = {};
  runInNewContext(source, {
    exports,
    URL,
    URLSearchParams,
    AbortSignal,
    location,
    process: { env: { NEXT_PUBLIC_API_BASE: "/api" } },
    require: () => ({
      currentAccount: () => account,
      currentAccountSubject: () => "auth-subject",
      authClient: () => ({ auth: { getSession: () => auth.promise } }),
      expireAccount: () => {},
    }),
    fetch: (url: URL) => {
      calls.push(url);
      return response.promise;
    },
  });
  const signIn = () =>
    auth.resolve({
      data: {
        session: { user: { id: "auth-subject" }, access_token: "fixture-only" },
      },
    });
  const reply = () =>
    response.resolve({
      ok: true,
      headers: new Headers(),
      json: async () => ({ shop: "shop-a" }),
    });
  return { request: exports.workspaceRequest!, location, calls, signIn, reply };
}

test("switching shops while Auth is pending cannot dispatch a write to the new shop", async () => {
  const h = harness();
  const pending = h.request("/shops/profile", { method: "PATCH", body: "{}" });
  h.location.search = "?shopId=shop-b";
  h.signIn();
  await assert.rejects(pending, /Gian hàng đã thay đổi/);
  assert.equal(h.calls.length, 0);
});

test("a response from the previous shop is discarded after switching", async () => {
  const h = harness();
  const pending = h.request("/bootstrap");
  h.signIn();
  await new Promise((done) => setImmediate(done));
  assert.equal(h.calls[0].searchParams.get("shopId"), "shop-a");
  h.location.search = "?shopId=shop-b";
  h.reply();
  await assert.rejects(pending, /Gian hàng đã thay đổi/);
});

test("section navigation in the same shop remains usable and keeps explicit scope", async () => {
  const h = harness();
  const pending = h.request("/bootstrap?shopId=shop-a");
  h.location.search = "?shopId=shop-a&section=products";
  h.signIn();
  h.reply();
  assert.equal(((await pending) as { shop: string }).shop, "shop-a");
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].searchParams.getAll("shopId").length, 1);
});
