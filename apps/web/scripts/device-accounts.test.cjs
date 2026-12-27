// Run with node scripts/device-accounts.test.cjs. All network requests are intercepted.
process.chdir(require("node:path").resolve(__dirname, ".."));
const es = require("esbuild"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright");
(async () => {
  const build = await es.build({
    stdin: {
      contents: `
import {createRoot} from "react-dom/client";
import {observeAuth,currentAccount,syncAccount,signOut} from "./lib/auth/session";
import {SwitchAccount} from "./features/seller/SellerAccountActions";
import AuthForm from "./features/account/AuthForm";
import BuyerAccountMenu from "./features/account/BuyerAccountMenu";
import "./styles/styles.css";
observeAuth();
const root=createRoot(document.getElementById('root'));
syncAccount().then(user=>{
 if (user && location.pathname === "/account" && !location.search) root.render(<><h1>{user.displayName}</h1><div className="quick"><BuyerAccountMenu placement="header"/></div><nav className="bottomnav"><BuyerAccountMenu placement="bottom"/></nav><BuyerAccountMenu placement="settings"/></>);
 else if(!user || location.pathname==='/account')root.render(<AuthForm view="signin" go={url=>location.assign(url)}/>);
 else root.render(<><h1>{user.displayName}</h1><SwitchAccount user={user} shop={{name:'Shop '+user.displayName,subjectType:"individual"}}/><button onClick={async()=>{await signOut();location.assign("/account?view=signin")}}>Logout</button></>);
});`,
      loader: "tsx",
      resolveDir: process.cwd(),
    },
    alias: { "@": process.cwd() },
    jsx: "automatic",
    bundle: true,
    write: false,
    outdir: "auth-test",
    define: {
      "process.env.NODE_ENV": '"production"',
      "process.env.NEXT_PUBLIC_API_BASE": '"/api/backend"',
      "process.env.NEXT_PUBLIC_SUPABASE_URL": '"https://fixture.supabase.co"',
      "process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY": '"fixture-public"',
      "process.env.NEXT_PUBLIC_AUTH_SITE_URL": '"https://test.invalid"',
    },
    logLevel: "silent",
  });
  const browser = await chromium.launch({ channel: "chrome" }),
    ctx = await browser.newContext(),
    p = await ctx.newPage(),
    errors = [];
  const origin = "https://test.invalid",
    button = (name, page = p) =>
      page.getByRole("button", { name, exact: true });
  const logins = [],
    revoked = [];
  let deny = "",
    offline = false;
  const who = (name) => ({
    id: "user-" + name,
    email: name + "@example.invalid",
  });
  const profile = (name) => ({
    id: "acct-" + name,
    email: name + "@example.invalid",
    displayName: "Seller " + name,
    shops: [{ id: "shop-" + name, name: "Shop " + name }],
    preferences: {},
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
  });
  ctx.setDefaultTimeout(6000);
  p.on("pageerror", (e) => errors.push(e.message));
  await ctx.route("**/*", async (r) => {
    const req = r.request(),
      url = new URL(req.url());
    const send = (json, status = 200) =>
      r.fulfill({
        status,
        json,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "*",
          "Access-Control-Allow-Methods": "POST,GET,OPTIONS",
        },
      });
    if (req.method() === "OPTIONS") return send({});
    if (url.pathname === "/bundle.js")
      return r.fulfill({
        contentType: "text/javascript",
        body: build.outputFiles.find((f) => f.path.endsWith(".js")).text,
      });
    if (url.pathname === "/bundle.css")
      return r.fulfill({
        contentType: "text/css",
        body: build.outputFiles.find((f) => f.path.endsWith(".css")).text,
      });
    if (req.isNavigationRequest())
      return r.fulfill({
        contentType: "text/html",
        body: '<meta charset="utf-8"><link rel="stylesheet" href="/bundle.css"><div id="root"></div><script src="/bundle.js"></script>',
      });
    if (url.pathname === "/auth/v1/token") {
      const body = req.postDataJSON();
      const name = body.email?.split("@")[0] || body.refresh_token?.slice(-1);
      if (body.email) logins.push(name);
      return send({
        access_token: "test-" + name,
        refresh_token: "refresh-" + name,
        token_type: "bearer",
        user: who(name),
        expires_in: 3600,
      });
    }
    const name = req.headers().authorization?.split("-").at(-1);
    if (url.pathname === "/api/backend/auth/me")
      return send(
        profile(name),
        offline && name === "a" ? 503 : name === deny ? 401 : 200,
      );
    if (url.pathname === "/auth/v1/logout") {
      revoked.push(name);
      return send({});
    }
    if (url.pathname === "/auth/v1/user") return send(who(name));
    return send({}, 404);
  });
  async function login(name) {
    await p.locator("input[name=email]").fill(name + "@example.invalid");
    await p.locator("input[name=password]").fill("temporary-TEST-only!");
    await p.locator("button[type=submit]").click();
    await current(name);
  }
  async function current(name, page = p) {
    await page
      .getByRole("heading", { name: "Seller " + name, exact: true })
      .waitFor();
    await page.getByText("Đang dùng").waitFor();
  }
  try {
    await p.goto(origin + "/account?view=signin&next=%2Fseller");
    await login("a");
    await button("Thêm tài khoản").click();
    await login("b");
    assert.deepEqual(logins, ["a", "b"]);
    assert.deepEqual(revoked, []);
    await p.reload();
    await current("b");
    await button("Chuyển").waitFor();
    console.log("A + B and reload PASS");
    await p.goto(origin + "/account");
    for (const [width, name] of [
      [1280, "a"],
      [390, "b"],
    ]) {
      await p.setViewportSize({ width, height: 780 });
      await button("Tài khoản").click();
      const dialog = p.getByRole("dialog");
      assert.equal(
        await dialog.locator("nav > :last-child").innerText(),
        "Đăng xuất",
      );
      await button("Chuyển tài khoản", dialog).click();
      await dialog.getByText("Đang dùng").waitFor();
      assert.ok(!(await dialog.innerText()).includes("Shop "));
      assert.ok(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
      await button("Chuyển", dialog).click();
      await p.getByRole("heading", { name: "Seller " + name }).waitFor();
      assert.equal(p.url(), origin + "/account");
    }
    await button("Chuyển tài khoản").click();
    await button("Thêm tài khoản").click();
    await p.getByText("Quay lại").click();
    await p.getByRole("heading", { name: "Seller b" }).waitFor();
    assert.deepEqual(logins, ["a", "b"]);
    console.log("Marketplace desktop, mobile, settings and cancel PASS");
    await p.setViewportSize({ width: 1280, height: 800 });
    await p.goto(origin + "/seller");
    await current("b");
    const second = await ctx.newPage();
    await second.goto(origin + "/seller");
    await current("b", second);
    await second.evaluate(() =>
      window.addEventListener(
        "storage",
        (e) => {
          if (e.key?.endsWith("-selected"))
            localStorage.setItem("enab.new-draft", "new-data");
        },
        true,
      ),
    );
    await p.evaluate(() =>
      localStorage.setItem("enab.test-draft", "belongs-to-b"),
    );
    offline = true;
    await button("Chuyển").click();
    await p.getByRole("alert").waitFor();
    await current("b");
    offline = false;
    assert.ok(await p.evaluate(() => localStorage.getItem("enab.test-draft")));
    await button("Chuyển").click();
    await current("a");
    await current("a", second);
    await second.close();
    assert.equal(
      await p.evaluate(() => localStorage.getItem("enab.new-draft")),
      "new-data",
    );
    assert.equal(
      await p.evaluate(() => localStorage.getItem("enab.test-draft")),
      null,
    );
    assert.deepEqual(logins, ["a", "b"]);
    await button("Chuyển").click();
    await current("b");
    assert.deepEqual(logins, ["a", "b"]);
    assert.ok(
      await p.evaluate(
        () => !JSON.stringify(localStorage).includes("temporary-TEST-only!"),
      ),
    );
    console.log(
      "A to B to A with no additional logins, other tab, cache clearing and outage PASS",
    );
    await p.evaluate(() => {
      const key = Object.keys(localStorage).find((k) =>
        k.endsWith("-profile-default"),
      );
      const label = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(
        key,
        JSON.stringify({ ...label, expiresAt: new Date(0).toISOString() }),
      );
    });
    await p.reload();
    await current("b");
    await button("Đăng nhập lại").click();
    assert.equal(
      await p.locator("input[name=email]").inputValue(),
      "a@example.invalid",
    );
    assert.deepEqual(logins, ["a", "b"]);
    await login("a");
    await button("Chuyển").click();
    await current("b");
    assert.equal(await button("Chuyển").count(), 1);
    console.log(
      "Expired session, prefilled reauthentication and deduplication PASS",
    );
    deny = "a";
    await button("Chuyển").click();
    await p.getByRole("alert").waitFor();
    await current("b");
    assert.equal(await button("Chuyển").count(), 0);
    deny = "";
    await button("Thêm tài khoản").click();
    await login("a");
    await button("Gỡ b@example.invalid khỏi thiết bị").click();
    await button("Gỡ khỏi thiết bị").click();
    await button("Chuyển").waitFor({ state: "detached" });
    assert.ok(revoked.includes("b"));
    await current("a");
    await button("Logout").click();
    await p.locator("input[name=email]").waitFor();
    assert.equal(
      await p.evaluate(
        () =>
          Object.keys(localStorage).filter((k) => k.includes("-profile-"))
            .length,
      ),
      0,
    );
    assert.deepEqual(errors, []);
    console.log("Revocation, forget and sign out PASS");
  } catch (e) {
    console.error(
      e.message.slice(0, 480),
      errors.slice(0, 4),
      (await p.locator("body").innerText()).slice(0, 380),
    );
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
