import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "dotenv";
import { Pool } from "pg";
import { accountController } from "../src/account";
import type { AuthRequest } from "../src/auth-context";

async function main() {
  const env = parse(readFileSync(resolve(__dirname, "../.env.local-postgres")));
  const url = new URL(env.DATABASE_ADMIN_URL);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.port, "55432");
  assert.equal(url.pathname, "/enab_local");
  const pool = new Pool({ connectionString: url.toString(), max: 1 });
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const sql = readFileSync(
      resolve(__dirname, "../../../enab_GD1_v2.1/account_features.sql"),
      "utf8",
    ).replace(/^(BEGIN;|COMMIT;|REVOKE .*)$/gm, "");
    await c.query(sql);
    const actors = [randomUUID(), randomUUID()];
    for (const id of actors)
      await c.query(
        "INSERT INTO enab.account(id,auth_subject,email,display_name) VALUES($1::uuid,$1::text,$2,'Test account')",
        [id, id + "@example.test"],
      );
    await c.query(
      "UPDATE enab.account SET phone_e164='+84901234567' WHERE id=$1",
      [actors[0]],
    );
    await c.query(
      "UPDATE enab.account SET phone_verified_at=now() WHERE id=$1",
      [actors[0]],
    );
    // Keep production controller transactions inside this isolated, rolled-back fixture.
    await c.query("SET LOCAL ROLE enab_app");
    let queue = Promise.resolve();
    const appQuery = (text: string, args?: unknown[]) => {
      const result = queue.then(() => c.query(text, args));
      queue = result.then(
        () => {},
        () => {},
      );
      return result;
    };
    const adapter = {
      query: appQuery,
      connect: async () => ({
        query: (text: string, args?: unknown[]) =>
          appQuery(
            text === "BEGIN"
              ? "SAVEPOINT operation"
              : text === "COMMIT"
                ? "RELEASE SAVEPOINT operation"
                : text === "ROLLBACK"
                  ? "ROLLBACK TO SAVEPOINT operation"
                  : text,
            args,
          ),
        release: () => {},
      }),
    } as unknown as Pool;
    const service = new (accountController(adapter))();
    const req = async (index = 0) => {
      const row = (
        await c.query("SELECT * FROM enab.account WHERE id=$1", [actors[index]])
      ).rows[0];
      return {
        auth: {
          id: row.id,
          email: row.email,
          displayName: row.display_name,
          preferences: row.preferences,
          user: { id: randomUUID() },
        },
      } as AuthRequest;
    };
    const rejected = async (work: () => Promise<unknown>, status: number) =>
      assert.rejects(
        work,
        (e: unknown) =>
          (e as { getStatus?: () => number }).getStatus?.() === status,
      );
    const owner = await req();
    owner.auth.user.last_sign_in_at = "2026-12-01T03:00:00.000Z";
    const ownerProfile = (await service.get(owner)).profile;
    assert.equal(ownerProfile.id, actors[0]);
    assert.equal(ownerProfile.phone, "+84901234567");
    assert.ok(ownerProfile.phoneVerifiedAt);
    assert.equal(ownerProfile.locale, "vi-VN");
    assert.equal(ownerProfile.timeZone, "Asia/Ho_Chi_Minh");
    assert.ok(ownerProfile.createdAt);
    assert.ok(ownerProfile.updatedAt);
    assert.equal(ownerProfile.lastLoginAt, "2026-12-01T03:00:00.000Z");
    assert.equal("auth_subject" in ownerProfile, false);
    assert.equal("token" in ownerProfile, false);
    const otherProfile = (await service.get(await req(1))).profile;
    assert.equal(otherProfile.id, actors[1]);
    assert.equal(otherProfile.phone, null);
    await rejected(
      async () =>
        service.profile(await req(), {
          displayName: "Tampered",
          phone: "+84999999999",
          status: "locked",
          emailVerifiedAt: "2026-01-01T00:00:00Z",
        }),
      400,
    );
    assert.equal(
      (await service.get(await req())).profile.displayName,
      "Test account",
    );
    const address = {
      recipient: "Người nhận",
      phone: "0901234567",
      city: "Hồ Chí Minh",
      detail: "123 Đường kiểm thử",
      label: "Nhà",
      deliveryNote: "",
      isDefault: false,
    };
    await rejected(
      async () =>
        service.add(await req(), { ...address, accountId: actors[1] }),
      400,
    );
    await rejected(
      async () => service.add(await req(), { ...address, phone: "1   2   3" }),
      400,
    );
    await rejected(
      async () =>
        service.password(await req(), {
          currentPassword: "current-password",
          password: "short",
        }),
      400,
    );
    await rejected(
      async () =>
        service.email(await req(), {
          currentPassword: "current-password",
          email: "bad-email",
        }),
      400,
    );
    const a = await service.add(await req(), address);
    const b = await service.add(await req(), { ...address, isDefault: true });
    assert.equal(
      (await service.get(await req())).addresses.filter((x) => x.isDefault)
        .length,
      1,
    );
    await rejected(
      async () => service.updateAddress(await req(1), a.id, address),
      404,
    );
    await rejected(async () => service.removeAddress(await req(1), a.id), 404);
    await service.removeAddress(await req(), b.id);
    assert.equal(
      (await service.get(await req())).addresses.some((x) => x.isDefault),
      false,
    );
    await service.profile(await req(), { displayName: "Tên đã sửa" });
    assert.equal(
      (await service.get(await req())).profile.displayName,
      "Tên đã sửa",
    );
    assert.equal(
      (await service.get(await req(1))).profile.displayName,
      "Test account",
    );
    await rejected(
      async () => service.payment(await req(), { method: "online" }),
      400,
    );
    const method = randomUUID();
    await c.query("RESET ROLE");
    await c.query(
      "INSERT INTO enab.payment_method(id,account_id,provider,token_ref,masked_label) VALUES($1,$2,'test-provider',$3,'•••• 1234')",
      [method, actors[0], randomUUID()],
    );
    await c.query("SET LOCAL ROLE enab_app");
    process.env.PAYMENT_ONLINE_ENABLED = "true";
    const visibleMethods = (await service.get(await req())).paymentMethods;
    assert.equal(visibleMethods.length, 1);
    assert.equal(JSON.stringify(visibleMethods).includes("token_ref"), false);
    delete process.env.PAYMENT_ONLINE_ENABLED;
    await rejected(async () => service.removeMethod(await req(1), method), 404);
    await service.removeMethod(await req(), method);
    assert.equal((await service.get(await req())).paymentMethods.length, 0);
    await service.preferences(await req(), {
      accessibility: { fontScale: 150, contrast: true, reducedMotion: true },
    });
    assert.equal(
      ((await service.get(await req())).accessibility as { fontScale: number })
        .fontScale,
      150,
    );
    assert.equal(
      ((await service.get(await req(1))).accessibility as { fontScale: number })
        .fontScale,
      100,
    );
    const policy = (await service.get(await req())).policy!;
    const preferences = ["orders", "marketing"].flatMap((topic) =>
      ["email", "in_app"].map((channel) => ({ topic, channel, enabled: true })),
    );
    await rejected(
      async () =>
        service.notifications(await req(), {
          contentId: policy.id,
          preferences: preferences.map(() => preferences[0]),
        }),
      400,
    );
    await service.notifications(await req(), {
      contentId: policy.id,
      preferences,
    });
    const canSend = async (topic = "marketing") =>
      (
        await c.query(
          "SELECT enab.can_send_account_notification($1,$2,'email') AS ok",
          [actors[0], topic],
        )
      ).rows[0].ok;
    assert.equal(await canSend(), true);
    await service.notifications(await req(), {
      contentId: policy.id,
      preferences: preferences.map((p) => ({
        ...p,
        enabled: p.topic !== "marketing",
      })),
    });
    assert.equal(await canSend(), false);
    assert.equal(await canSend("security"), true);
    await service.notifications(await req(), {
      contentId: policy.id,
      preferences,
    });
    await service.consent(await req(), {
      contentId: policy.id,
      accepted: false,
    });
    assert.equal(await canSend(), false);
    assert.equal(
      (await service.get(await req())).notifications
        .filter((p) => p.topic === "marketing")
        .some((p) => p.enabled),
      false,
    );
    await service.notifications(await req(), {
      contentId: policy.id,
      preferences,
    });
    await c.query("RESET ROLE");
    await c.query(
      "INSERT INTO enab.content(kind,slug,version,title,body,published_at) VALUES('policy','account-marketing-consent',$1,'Test policy','Changed text',now())",
      [policy.version + 1],
    );
    await c.query("SET LOCAL ROLE enab_app");
    assert.equal(await canSend(), false);
    await rejected(
      async () =>
        service.consent(await req(), { contentId: policy.id, accepted: true }),
      409,
    );
    assert.equal(
      (
        await c.query(
          "SELECT count(*)::int AS n FROM enab.consent WHERE user_id=$1",
          [actors[0]],
        )
      ).rows[0].n,
      5,
    );
    console.log(
      "Passed account SQL integration: strict validation, ownership, default addresses, masked/removed payments, profile isolation, accessibility isolation, notification opt-out, consent history/version, rollback.",
    );
  } finally {
    await c.query("ROLLBACK");
    c.release();
    await pool.end();
  }
}
main().catch((e) => {
  console.error("Account test failed", e.message);
  process.exitCode = 1;
});
