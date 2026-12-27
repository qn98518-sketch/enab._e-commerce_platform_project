import assert from "node:assert/strict";
import { test, mock } from "node:test";
import {
  authClient,
  syncAccount,
  currentAccount,
  clearAccount,
  updateAccountAvatar,
} from "./session";

test("a temporary API outage retains the same buyer's draft, while account switches and forbidden access clear it", async () => {
  const previousFetch = globalThis.fetch;
  const previousEnv = {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    base: process.env.NEXT_PUBLIC_API_BASE,
  };
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  };
  // clearAccount enumerates actual Storage keys as well as calling removeItem.
  const proxy = new Proxy(storage, {
    ownKeys: () => [...entries.keys()],
    getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true }),
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      localStorage: proxy,
      sessionStorage: storage,
    }),
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: proxy,
  });
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: storage,
  });
  process.env.NEXT_PUBLIC_SUPABASE_URL =
    "https://abcdefghijklmnopqrst.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-public-key";
  process.env.NEXT_PUBLIC_API_BASE = "https://api.example.invalid";
  const client = authClient();
  await client.auth.initialize();
  let subject = "auth-buyer-a",
    status = 200;
  mock.method(client.auth, "getSession", async () => ({
    data: { session: { user: { id: subject }, access_token: "fixture" } },
    error: null,
  }));
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    return status === 200
      ? Response.json({
          id: subject === "auth-buyer-a" ? "business-a" : "business-b",
          preferences: {},
          expiresAt: new Date(Date.now() + 60000).toISOString(),
        })
      : Response.json({}, { status });
  };
  try {
    await syncAccount();
    assert.equal(currentAccount()?.id, "business-a");
    const before = requests;
    await Promise.all([syncAccount(), syncAccount(), syncAccount()]);
    assert.equal(
      requests - before,
      1,
      "concurrent checks share one API request",
    );
    await syncAccount();
    assert.equal(
      requests - before,
      2,
      "later checks still validate on the server",
    );
    localStorage.setItem("enab.test-draft", "unsaved input");
    localStorage.setItem("enab:interface-language", "en");
    status = 503;
    await assert.rejects(() => syncAccount());
    assert.equal(currentAccount()?.id, "business-a");
    assert.equal(localStorage.getItem("enab.test-draft"), "unsaved input");
    // F02: reloading the same account (enab.session.owner === business-a) retains localStorage drafts.
    assert.equal(localStorage.getItem("enab.session.owner"), "business-a");
    status = 200;
    await syncAccount();
    assert.equal(currentAccount()?.id, "business-a");
    assert.equal(localStorage.getItem("enab.test-draft"), "unsaved input");
    status = 503;
    subject = "auth-buyer-b";
    await assert.rejects(() => syncAccount());
    assert.equal(currentAccount(), null);
    assert.equal(localStorage.getItem("enab.test-draft"), null);
    assert.equal(localStorage.getItem("enab:interface-language"), "en");
    status = 200;
    await syncAccount();
    assert.equal(currentAccount()?.id, "business-b");
    assert.equal(localStorage.getItem("enab.session.owner"), "business-b");
    // A slow response for the previous provider identity must never replace the new buyer.
    const normalFetch = globalThis.fetch;
    let releaseOld!: () => void;
    let markStarted!: () => void;
    const oldStarted = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const oldBlocked = new Promise<void>((resolve) => {
      releaseOld = resolve;
    });
    globalThis.fetch = async () => {
      const requestedSubject = subject;
      if (requestedSubject === "auth-buyer-a") {
        markStarted();
        await oldBlocked;
      }
      return Response.json({
        id: requestedSubject === "auth-buyer-a" ? "business-a" : "business-b",
        preferences: {},
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
    };
    subject = "auth-buyer-a";
    const oldCheck = syncAccount();
    await oldStarted;
    subject = "auth-buyer-b";
    await syncAccount();
    releaseOld();
    await oldCheck;
    assert.equal(currentAccount()?.id, "business-b");
    // A response started before a confirmed avatar save cannot restore its old URL.
    let releaseAvatar!: () => void;
    let startedAvatar!: () => void;
    const avatarStarted = new Promise<void>((resolve) => {
      startedAvatar = resolve;
    });
    const avatarBlocked = new Promise<void>((resolve) => {
      releaseAvatar = resolve;
    });
    globalThis.fetch = async () => {
      startedAvatar();
      await avatarBlocked;
      return Response.json({
        id: "business-b",
        avatarUrl: null,
        preferences: {},
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
    };
    const staleAvatarCheck = syncAccount();
    await avatarStarted;
    updateAccountAvatar(
      "business-a",
      "https://outside.invalid/wrong-owner.webp",
    );
    assert.equal(currentAccount()?.avatarUrl, undefined);
    updateAccountAvatar(
      "business-b",
      "https://example.invalid/confirmed-avatar.webp",
    );
    releaseAvatar();
    await staleAvatarCheck;
    assert.equal(
      currentAccount()?.avatarUrl,
      "https://example.invalid/confirmed-avatar.webp",
    );
    globalThis.fetch = normalFetch;
    status = 403;
    await assert.rejects(() => syncAccount());
    assert.equal(currentAccount(), null);
  } finally {
    clearAccount();
    await client.auth.stopAutoRefresh();
    mock.restoreAll();
    globalThis.fetch = previousFetch;
    for (const [key, value] of Object.entries({
      NEXT_PUBLIC_SUPABASE_URL: previousEnv.url,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: previousEnv.key,
      NEXT_PUBLIC_API_BASE: previousEnv.base,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
