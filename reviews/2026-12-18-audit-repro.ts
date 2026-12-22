// Read-only reproductions: stub upstream/SQL only; no credentials or real DB writes.
import "../apps/api/node_modules/reflect-metadata";
import assert from "node:assert/strict";
import { proxyBackend } from "../apps/web/lib/backend/proxy";
import { InboxService } from "../apps/api/src/inbox";
import type { Pool } from "../apps/api/node_modules/pg";

async function main() {
  const id = "00000000-0000-4000-8000-000000000001";
  const path = ["verification", "evidence", id];
  for (const mime of ["application/octet-stream", "application/pdf"]) {
    const result = await proxyBackend(
      new Request("https://web.example.invalid/api/backend/" + path.join("/"), {
        headers: { Authorization: "Bearer synthetic-test-token" },
      }),
      path,
      {
        upstream: "https://api.example.invalid",
        deployed: false,
        oidc: async () => undefined,
        fetch: async () => new Response("%PDF-1.7 synthetic", {
          status: 200,
          headers: { "Content-Type": mime, "Content-Disposition": "attachment" },
        }),
      },
    );
    assert.equal(result.status, mime === "application/pdf" ? 200 : 503);
    console.log(JSON.stringify({ reproduction: "evidence-mime", upstreamStatus: 200, mime, bffStatus: result.status }));
  }

  const staffA = id;
  const buyer = "00000000-0000-4000-8000-000000000002";
  const staffB = "00000000-0000-4000-8000-000000000003";
  const thread = { id, shopId: id, buyer_id: buyer, name: "Synthetic buyer", side: "shop", skuId: null, orderId: null, productName: null, lastBody: "Shop reply", lastAt: null, unread: 1 };
  let selectedUnreadPredicate = false;
  const client = {
    async query(sql: string) {
      let rows: unknown[] = [];
      if (sql.includes("FROM enab.account WHERE id=$1")) rows = [{ id: staffA }];
      else if (sql.startsWith("SELECT c.id,c.shop_id")) {
        selectedUnreadPredicate = sql.includes("u.sender_id<>$1");
        rows = [thread];
      } else if (sql.startsWith("SELECT id,body,sent_at")) rows = [{ id, body: "Shop reply", sentAt: "2026-12-18T00:00:00Z", sequence: "1", sender_id: staffB }];
      return { rows, rowCount: rows.length };
    },
    release() {},
  };
  const service = new InboxService({ connect: async () => client } as unknown as Pool);
  const result = await service.history(staffA, id, {});
  assert.equal(result.conversation.side, "shop");
  assert.equal(result.items[0].mine, false);
  assert.equal(selectedUnreadPredicate, true);
  console.log(JSON.stringify({ reproduction: "shared-shop-message-side", viewer: "staff-A", sender: "staff-B-same-shop", buyerDifferentFromSender: staffB !== buyer, actualMine: result.items[0].mine, unreadPredicateComparesIndividualActor: selectedUnreadPredicate }));
}
void main().catch((error) => { console.error(error); process.exitCode = 1; });
