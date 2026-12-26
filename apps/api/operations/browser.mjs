import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
export async function exercise(keys, spec) {
  const browser = await chromium.launch({
    channel: process.env.ADMIN_BROWSER || "msedge",
  });
  const base = "http://127.0.0.1:4310/admin/portal";
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 960 },
    });
    const p = await context.newPage();
    const accessibility = async () => {
      const report = await new AxeBuilder({ page: p })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      console.log(
        "Axe",
        report.violations
          .map(
            (v) =>
              v.id +
              " " +
              v.nodes
                .slice(0, 2)
                .map((n) => n.target)
                .join(","),
          )
          .join("; ") || "passed",
      );
      assert.equal(report.violations.length, 0);
    };
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (
        r.status() >= 400 &&
        !(r.status() === 401 && r.url().endsWith("/workspace"))
      )
        errors.push(r.status() + " " + r.url());
    });
    p.setDefaultTimeout(12000);
    await Promise.all([
      p.waitForResponse((r) => r.url().endsWith("/workspace"), {
        timeout: 60000,
      }),
      p.goto(base, { timeout: 60000 }),
    ]);
    assert.equal(await p.locator("#sidebar,.hamburger").count(), 0);
    const card = await p.locator("main form").boundingBox();
    assert.ok(
      Math.abs(card.x + card.width / 2 - p.viewportSize().width / 2) < 2,
    );
    await accessibility();
    let n = 0;
    for (const group of spec.groups) {
      await p.locator("input[name=key]").fill(keys[group.role]);
      await p.getByRole("button", { name: "Đăng nhập" }).click();
      await p.locator(".hero-admin").waitFor();
      assert.equal(await p.locator("#sidebar,.hamburger").count(), 2);
      if (group.id === "identity") await accessibility();
      if (group.id === "identity")
        await p.screenshot({ path: join(tmpdir(), "ops-home.png") });
      for (const screen of spec.screens.filter((s) => s.group === group.id)) {
        const loaded = p.waitForResponse((r) =>
          r.url().endsWith("/rows/" + screen.id),
        );
        await p.evaluate((id) => (location.hash = id), screen.id);
        assert.ok((await loaded).ok(), screen.id);
        assert.equal(await p.locator("h1").first().textContent(), screen.title);
        await p.locator("table").first().waitFor();
        n++;
        if (screen.id === "products") await accessibility();
        if (screen.id === "products")
          await p.screenshot({ path: join(tmpdir(), "ops-product.png") });
        if (["seller-app", "tickets", "posts"].includes(screen.id)) {
          const [needle, action] = {
            "seller-app": ["UAT Seller", "approve"],
            tickets: ["UAT Support", "assign"],
            posts: ["UAT Post", "approve"],
          }[screen.id];
          const rule = screen.actions.find((a) => a.key === action);
          await p.getByLabel("Tìm kiếm", { exact: true }).fill(needle);
          const row = p.locator("tbody tr").filter({ hasText: needle });
          await row.getByRole("button", { name: "Chi tiết" }).click();
          const dialog = p.locator("dialog");
          if (screen.id === "seller-app") {
            assert.ok((await dialog.locator(".detail-grid").count()) >= 3);
            const layout = () =>
              dialog
                .locator(".detail-grid")
                .first()
                .evaluate((grid) => {
                  const [first, second] = grid.children;
                  return {
                    stacked:
                      first.querySelector("strong").getBoundingClientRect()
                        .top >=
                      first.querySelector("small").getBoundingClientRect()
                        .bottom,
                    columns: first.offsetTop === second.offsetTop ? 2 : 1,
                  };
                });
            assert.deepEqual(await layout(), { stacked: true, columns: 2 });
            await p.setViewportSize({ width: 390, height: 844 });
            assert.deepEqual(await layout(), { stacked: true, columns: 1 });
            assert.ok(
              await dialog
                .locator(".modal-footer")
                .evaluate(
                  (el) => el.getBoundingClientRect().bottom <= innerHeight,
                ),
            );
            await p.setViewportSize({ width: 1440, height: 960 });
            for (const key of ["supplement", "reject"]) {
              const choice = screen.actions.find((a) => a.key === key);
              await dialog
                .getByRole("button", { name: choice.label, exact: true })
                .click();
              assert.equal(
                await dialog.locator("h2").innerText(),
                choice.label,
              );
              assert.equal(await dialog.locator(".detail-grid").count(), 0);
              assert.equal(
                await dialog.locator("textarea").count(),
                key === "supplement" ? 2 : 1,
              );
              assert.equal(
                await dialog.locator(".notice .pill").last().innerText(),
                choice.next,
              );
              await dialog.locator("textarea[name=reason]").fill("UAT");
              if (key === "supplement") {
                await dialog.getByText("Xác nhận thao tác").click();
                assert.ok(
                  await dialog
                    .locator("textarea[name=missing]:invalid")
                    .count(),
                );
              }
              await dialog.getByText("Quay lại").click();
              await dialog.locator(".detail-grid").first().waitFor();
            }
          }
          await dialog
            .getByRole("button", { name: rule.label, exact: true })
            .click();
          if (screen.id === "seller-app")
            await dialog
              .locator("select[name=verified]")
              .selectOption({ label: "Đạt" });
          const confirm = dialog.getByRole("button", {
            name: "Xác nhận thao tác",
          });
          await confirm.click();
          assert.ok(await dialog.isVisible());
          await dialog.locator("textarea").fill("UAT test");
          await confirm.click();
          await row.getByText(rule.next, { exact: true }).waitFor();
        }
        if (screen.id === "courses") {
          await p.getByText("+ Tạo mới", { exact: true }).click();
          const fields = p.locator("dialog input");
          for (let i = 0; i < (await fields.count()); i++)
            await fields.nth(i).fill("Browser test");
          await p.locator("dialog textarea").fill("test");
          await p.getByText("Xác nhận thao tác", { exact: true }).click();
          await p.locator("tbody").getByText("Browser test").first().waitFor();
          await p.reload();
          await p.locator("tbody").getByText("Browser test").first().waitFor();
        }
      }
      await p.locator(".account").click();
      await p.locator("input[name=key]").waitFor();
      assert.equal(await p.locator("#sidebar,.hamburger").count(), 0);
      await p.evaluate(() => (location.hash = "dashboard"));
      console.log(group.id, n);
    }
    assert.equal(n, 150);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.locator("input[name=key]").fill(keys.verification);
    await p.getByRole("button", { name: "Đăng nhập" }).click();
    await p.locator(".hero-admin").waitFor();
    await p.screenshot({ path: join(tmpdir(), "ops-mobile.png") });
    await p.locator(".hamburger").click();
    await p.locator(".sidebar.open").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
