import assert from "node:assert/strict";
import { test } from "node:test";
import { proxyBackend } from "./proxy";
const upstream = "https://api.example.invalid";
const base = "https://shop.example.invalid/api/backend/";

test("private routes require a bearer token before calling OIDC or the backend", async () => {
  let called = false;
  const r = await proxyBackend(new Request(base + "account"), ["account"], {
    upstream,
    deployed: true,
    oidc: async () => {
      called = true;
      return "server";
    },
  });
  assert.equal(r.status, 401);
  assert.equal(called, false);
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("only configured origin and allowlisted routes receive server OIDC; browser cookies and spoofed headers are dropped", async () => {
  let reached = false;
  const r = await proxyBackend(
    new Request(base + "auth/me", {
      headers: {
        Authorization: "Bearer buyer-token",
        Cookie: "private-cookie",
        "x-vercel-trusted-oidc-idp-token": "attacker",
        "x-forwarded-host": "attacker.invalid",
      },
    }),
    ["auth", "me"],
    {
      upstream,
      deployed: true,
      oidc: async () => "server-oidc",
      fetch: async (url, options) => {
        reached = true;
        assert.equal(String(url), upstream + "/auth/me");
        const h = new Headers(options?.headers);
        assert.equal(h.get("authorization"), "Bearer buyer-token");
        assert.equal(h.get("x-vercel-trusted-oidc-idp-token"), "server-oidc");
        assert.equal(h.get("cookie"), null);
        assert.equal(h.get("x-forwarded-host"), null);
        assert.equal(options?.redirect, "manual");
        return Response.json(
          { id: "buyer" },
          {
            headers: {
              "Set-Cookie": "do-not-forward",
              "x-vercel-trusted-oidc-idp-token": "never-return",
            },
          },
        );
      },
    },
  );
  assert.equal(reached, true);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("set-cookie"), null);
  assert.equal(r.headers.get("x-vercel-trusted-oidc-idp-token"), null);
});

test("blocks arbitrary proxy paths, encoded traversal, unexpected methods and cross-site writes", async () => {
  const config = {
    upstream,
    deployed: true,
    oidc: async () => {
      throw Error("must not request token");
    },
  };
  for (const path of [
    ["https:", "attacker.invalid"],
    ["account", ".."],
    ["account%2f.."],
    ["internal"],
  ])
    assert.equal(
      (await proxyBackend(new Request(base + "x"), path, config)).status,
      404,
    );
  assert.equal(
    (
      await proxyBackend(
        new Request(base + "products", { method: "POST" }),
        ["products"],
        config,
      )
    ).status,
    404,
  );
  const r = await proxyBackend(
    new Request(base + "account/profile", {
      method: "PATCH",
      headers: {
        Authorization: "Bearer buyer",
        Origin: "https://attacker.invalid",
        "Content-Type": "application/json",
      },
      body: "{}",
    }),
    ["account", "profile"],
    config,
  );
  assert.equal(r.status, 403);
});

test("redirects and Vercel HTML auth errors become retryable 503, not logout or leaked login links", async () => {
  for (const result of [
    new Response(null, {
      status: 302,
      headers: { Location: "https://attacker.invalid" },
    }),
    new Response("private-auth-page", {
      status: 401,
      headers: { "Content-Type": "text/html" },
    }),
  ]) {
    const r = await proxyBackend(
      new Request(base + "auth/me", {
        headers: { Authorization: "Bearer buyer" },
      }),
      ["auth", "me"],
      {
        upstream,
        deployed: true,
        oidc: async () => "server",
        fetch: async () => result,
      },
    );
    assert.equal(r.status, 503);
    assert.equal(r.headers.get("location"), null);
    assert.doesNotMatch(await r.text(), /private-auth-page|attacker/);
  }
});

test("fails closed for missing OIDC and unsafe upstream configuration", async () => {
  for (const configured of [
    "http://localhost:4000",
    "https://user:password@api.invalid",
    "https://api.invalid/path",
    "https://api.invalid?x=1",
    undefined,
  ]) {
    const r = await proxyBackend(new Request(base + "health"), ["health"], {
      upstream: configured,
      deployed: true,
      oidc: async () => undefined,
    });
    assert.equal(r.status, 503);
  }
  const r = await proxyBackend(new Request(base + "health"), ["health"], {
    upstream,
    deployed: true,
    oidc: async () => undefined,
  });
  assert.equal(r.status, 503);
});

test("rejects oversized streamed JSON even without a declared content length", async () => {
  const r = await proxyBackend(
    new Request(base + "account/profile", {
      method: "PATCH",
      headers: {
        Authorization: "Bearer buyer",
        "Content-Type": "application/json",
      },
      body: " ".repeat(3 * 1024 * 1024 + 1),
    }),
    ["account", "profile"],
    {
      upstream,
      deployed: true,
      oidc: async () => {
        throw Error("must not call");
      },
    },
  );
  assert.equal(r.status, 413);
});

test("preserves real backend 401/404 and evidence attachment headers without caching", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  for (const result of [
    Response.json({ message: "Phiên không hợp lệ" }, { status: 401 }),
    Response.json({ message: "Không tìm thấy bằng chứng." }, { status: 404 }),
    new Response("%PDF-1.7", {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": "attachment; filename=evidence.pdf",
      },
    }),
    new Response("jpeg", {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Disposition": "attachment; filename*=UTF-8''proof.jpg",
      },
    }),
    new Response("png", {
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": "attachment; filename*=UTF-8''proof.png",
      },
    }),
  ]) {
    const r = await proxyBackend(
      new Request(base + "verification/evidence/" + id, {
        headers: { Authorization: "Bearer buyer" },
      }),
      ["verification", "evidence", id],
      {
        upstream,
        deployed: true,
        oidc: async () => "server",
        fetch: async () => result,
      },
    );
    assert.equal(r.status, result.status);
    assert.equal(
      r.headers.get("content-type"),
      result.headers.get("content-type"),
    );
    assert.equal(
      r.headers.get("content-disposition"),
      result.headers.get("content-disposition"),
    );
    assert.equal(r.headers.get("cache-control"), "no-store");
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  }
});

test("blocks unsafe evidence MIME, inline PDF, redirects and binary responses on non-evidence routes", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const blockedEvidenceResponses = [
    new Response("%PDF-1.7", {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": "attachment; filename=evidence.pdf",
      },
    }),
    new Response("<html>bad</html>", {
      headers: {
        "Content-Type": "text/html",
        "Content-Disposition": "attachment; filename=bad.html",
      },
    }),
    new Response("<svg/>", {
      headers: {
        "Content-Type": "image/svg+xml",
        "Content-Disposition": "attachment; filename=bad.svg",
      },
    }),
    new Response("%PDF-1.7", {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": "inline; filename=evidence.pdf",
      },
    }),
    new Response("%PDF-1.7", {
      headers: {
        "Content-Type": "application/pdf",
      },
    }),
    new Response(null, {
      status: 302,
      headers: { Location: "https://attacker.invalid/file.pdf" },
    }),
  ];
  for (const upstreamResponse of blockedEvidenceResponses) {
    const r = await proxyBackend(
      new Request(base + "verification/evidence/" + id, {
        headers: { Authorization: "Bearer buyer" },
      }),
      ["verification", "evidence", id],
      {
        upstream,
        deployed: true,
        oidc: async () => "server",
        fetch: async () => upstreamResponse,
      },
    );
    assert.equal(r.status, 503);
    assert.equal(r.headers.get("content-disposition"), null);
    assert.equal(r.headers.get("location"), null);
    assert.equal(r.headers.get("cache-control"), "no-store");
  }

  const binaryOnJsonRoute = await proxyBackend(
    new Request(base + "account", {
      headers: { Authorization: "Bearer buyer" },
    }),
    ["account"],
    {
      upstream,
      deployed: true,
      oidc: async () => "server",
      fetch: async () =>
        new Response("%PDF-1.7", {
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": "attachment; filename=leak.pdf",
          },
        }),
    },
  );
  assert.equal(binaryOnJsonRoute.status, 503);
});

test("allows bodyless PATCH/DELETE writes without Content-Type while still rejecting non-JSON bodies or wrong Content-Type", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const bodylessRoutes: [string, string[]][] = [
    ["PATCH", ["verification", "claims", id, "withdraw"]],
    ["DELETE", ["account", "addresses", id]],
    ["PATCH", ["account", "payment", id]],
    ["DELETE", ["account", "payment", id]],
  ];
  for (const [method, path] of bodylessRoutes) {
    let forwardedContentType: string | null = "unset";
    const r = await proxyBackend(
      new Request(base + path.join("/"), {
        method,
        headers: { Authorization: "Bearer buyer" },
      }),
      path,
      {
        upstream,
        deployed: true,
        oidc: async () => "server",
        fetch: async (_url, options) => {
          forwardedContentType = new Headers(options?.headers).get(
            "content-type",
          );
          assert.equal(options?.body, undefined);
          return Response.json({ ok: true });
        },
      },
    );
    assert.equal(r.status, 200, `${method} ${path.join("/")}`);
    assert.equal(forwardedContentType, null);
  }

  const missingTypeWithBody = await proxyBackend(
    new Request(base + "account/profile", {
      method: "PATCH",
      headers: { Authorization: "Bearer buyer" },
      body: JSON.stringify({ displayName: "A" }),
    }),
    ["account", "profile"],
    { upstream, deployed: true, oidc: async () => "server" },
  );
  assert.equal(missingTypeWithBody.status, 415);

  const wrongTypeEmptyBody = await proxyBackend(
    new Request(base + `account/addresses/${id}`, {
      method: "DELETE",
      headers: {
        Authorization: "Bearer buyer",
        "Content-Type": "text/plain",
      },
    }),
    ["account", "addresses", id],
    { upstream, deployed: true, oidc: async () => "server" },
  );
  assert.equal(wrongTypeEmptyBody.status, 415);
});

test("supports private Vercel Service Binding URLs with prefix paths without requiring external OIDC", async () => {
  let fetchedUrl = "";
  const r = await proxyBackend(
    new Request(base + "products?made=1"),
    ["products"],
    {
      upstream: "http://127.0.0.1:4001/svc-api",
      deployed: true,
      internalBinding: true,
      oidc: async () => {
        throw Error("internal binding should not require external OIDC");
      },
      fetch: async (url, options) => {
        fetchedUrl = String(url);
        assert.equal(
          new Headers(options?.headers).get("x-vercel-trusted-oidc-idp-token"),
          null,
        );
        return Response.json([]);
      },
    },
  );
  assert.equal(r.status, 200);
  assert.equal(fetchedUrl, "http://127.0.0.1:4001/svc-api/products?made=1");

  for (const bad of [
    "http://user:pass@127.0.0.1:4001/svc-api",
    "ftp://127.0.0.1:4001/svc-api",
    "https://internal.invalid/svc-api?x=1",
  ]) {
    const res = await proxyBackend(new Request(base + "health"), ["health"], {
      upstream: bad,
      deployed: true,
      internalBinding: true,
      oidc: async () => undefined,
    });
    assert.equal(res.status, 503);
  }
});
