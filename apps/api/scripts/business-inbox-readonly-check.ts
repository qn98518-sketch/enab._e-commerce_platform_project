// Runtime-role read-only integration check. No Auth accounts, messages or product changes.
import "reflect-metadata";
import assert from "node:assert/strict";
import { createPool } from "../src/database";
import { InboxService } from "../src/inbox";
import { businessNeedsSchema } from "@enab/shared/workspace";
async function main() {
  const pool = createPool();
  try {
    const role = (await pool.query("SELECT current_user AS name")).rows[0].name;
    assert.equal(role, "enab_app", "Use the dedicated runtime role, not an owner/admin role");
    const avatars = (
      await pool.query(
        `SELECT count(*)::int AS configured,
      count(*) FILTER (WHERE auth_subject <> $1 || split_part(avatar_key,'/',1))::int AS mismatched
      FROM enab.account WHERE status='active' AND closed_at IS NULL AND avatar_key IS NOT NULL`,
        [process.env.SUPABASE_URL?.replace(/\/$/, "") + "/auth/v1:"],
      )
    ).rows[0];
    assert.equal(
      avatars.mismatched,
      0,
      "Avatar identity binding must match the configured Supabase issuer",
    );
    const products = (
      await pool.query(`SELECT c.id,
      (SELECT l.draft_data->'businessNeeds' FROM enab.listing l WHERE l.product_id=c.product_id
       AND l.status='approved' ORDER BY l.version DESC LIMIT 1) AS needs
      FROM enab.catalog c ORDER BY c.id`)
    ).rows;
    for (const p of products)
      if (p.needs != null)
        assert.ok(businessNeedsSchema.safeParse(p.needs).success);
    const pair = (
      await pool.query(`SELECT c.buyer_id,s.owner_id FROM enab.conversation c
      JOIN enab.shop s ON s.id=c.shop_id JOIN enab.account a ON a.id=c.buyer_id
      JOIN enab.account o ON o.id=s.owner_id
      WHERE s.status='active' AND a.status='active' AND o.status='active'
      ORDER BY c.updated_at DESC LIMIT 1`)
    ).rows[0];
    let checkedSides = 0,
      withAvatar = 0;
    const service = new InboxService(pool);
    if (pair)
      for (const actor of [pair.buyer_id, pair.owner_id]) {
        const list = await service.list(actor, { limit: 100 });
        for (const item of list.items) {
          assert.equal("peer_subject" in item, false);
          assert.equal("peer_avatar" in item, false);
          if (item.avatarUrl) {
            assert.match(item.avatarUrl, /^https:\/\//);
            withAvatar++;
          }
        }
        if (list.items[0]) {
          const history = await service.history(actor, list.items[0].id, {});
          assert.equal(history.conversation.avatarUrl, list.items[0].avatarUrl);
        }
        checkedSides++;
      }
    console.log(
      JSON.stringify({
        status: "PASS",
        runtime: role,
        readOnly: true,
        products: products.length,
        tagged: products.filter((p) => p.needs?.length).length,
        configuredAvatars: avatars.configured,
        checkedSides,
        conversationAvatars: withAvatar,
      }),
    );
  } finally {
    await pool.end();
  }
}
main().catch(() => {
  console.error(
    "Business/inbox read-only runtime check failed (no secrets logged).",
  );
  process.exitCode = 1;
});
