import "reflect-metadata";
import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { HttpException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { WorkspaceFiles } from "../src/workspace/files";
import { WorkspaceProducts } from "../src/workspace/products";
import type { Client } from "../src/workspace/context";
import { WorkspaceContext } from "../src/workspace/context";
import { WorkspaceShops } from "../src/workspace/shops";
import { providerClient, type AuthContext } from "../src/auth-context";
import {
  productFields,
  applicationFields,
  ticketInput,
  payoutInput,
} from "@enab/shared/workspace";
import { quoteChanges } from "../src/commerce";
import { notice } from "../src/inbox";
import type { CheckoutQuote } from "@enab/shared/checkout";
const id = "00000000-0000-4000-8000-000000000001",
  other = "00000000-0000-4000-8000-000000000002";
const denied = (n: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === n;
test("partial B2B metadata preserves listing and SKU fields without overriding a saved zero or empty string", async () => {
  const client = {
    async query(sql: string) {
      if (sql.includes("FROM enab.sku"))
        return { rows: [{ code: "A01", price: "65000", stock: 7 }] };
      if (sql.includes("FROM enab.category"))
        return { rows: [{ name: "Gốm" }] };
      assert.match(sql, /FROM enab.listing_image/);
      return { rows: [] };
    },
  } as unknown as Client;
  const products = new WorkspaceProducts({} as WorkspaceContext);
  const listing = { id: other, title: "Bình hoa", description: "Gốm thủ công" };
  const product = { id, category_id: other };
  const data = await products.data(client, product, {
    ...listing, draft_data: { businessNeeds: ["gift"] },
  });
  assert.equal(data.name, listing.title);
  assert.equal(data.sku, "A01");
  assert.equal(data.price, 65000);
  assert.deepEqual(data.businessNeeds, ["gift"]);
  assert.ok(productFields.safeParse(data).success);
  const edited = await products.data(client, product, {
    ...listing, draft_data: { name: "", stock: 0 },
  });
  assert.equal(edited.name, "");
  assert.equal(edited.stock, 0);
});
test("strict workspace contracts reject role/owner injection and invalid values", () => {
  assert.equal(
    ticketInput.safeParse({
      requestKey: id,
      topic: "a",
      body: "b",
      ownerId: other,
    }).success,
    false,
  );
  assert.equal(
    applicationFields.safeParse({
      sellerType: "individual",
      name: "a",
      role: "admin",
    }).success,
    false,
  );
  assert.equal(
    payoutInput.safeParse({
      bankName: "A",
      accountNumber: "123456",
      password: "x",
      reauthToken: "fake",
    }).success,
    false,
  );
  const p = {
    name: "a",
    category: "b",
    description: "c",
    image: "",
    alt: "",
    sku: "a",
    price: 1000,
    stock: 1,
    madeToOrderCapacity: 0,
  };
  assert.deepEqual(
    productFields.parse({ ...p, businessNeeds: ["gift", "event"] })
      .businessNeeds,
    ["gift", "event"],
  );
  assert.equal(productFields.parse(p).businessNeeds, undefined);
  for (const patch of [
    { price: 1.5 },
    { stock: -1 },
    { stock: 1.1 },
    { actorId: other },
    { originEvidenceIds: ["bad"] },
    { businessNeeds: ["gift", "gift"] },
    { businessNeeds: ["unknown"] },
  ])
    assert.equal(productFields.safeParse({ ...p, ...patch }).success, false);
});
test("uploads verify actual bytes and normalize images; SVG/HTML/invalid PDF rejected", async () => {
  const f = new WorkspaceFiles({} as WorkspaceContext);
  for (const raw of [
    {
      filename: "x.svg",
      content:
        "data:image/svg+xml;base64," + Buffer.from("<svg/>").toString("base64"),
    },
    {
      filename: "x.pdf",
      content:
        "data:application/pdf;base64," +
        Buffer.from("<html>bad</html>").toString("base64"),
    },
    {
      filename: "x.jpg",
      content:
        "data:image/jpeg;base64," +
        Buffer.from("not a jpeg").toString("base64"),
    },
  ])
    await assert.rejects(f.normalize(raw), denied(400));
  const image = await sharp({
    create: { width: 4, height: 4, channels: 3, background: "#00594f" },
  })
    .png()
    .toBuffer();
  const normalized = await f.normalize(
    {
      filename: "../a.png",
      content: "data:image/png;base64," + image.toString("base64"),
    },
    true,
  );
  assert.equal(normalized.mime, "image/webp");
  assert.equal(normalized.name.includes("/"), false);
  assert.equal((await sharp(normalized.bytes).metadata()).format, "webp");
});
test("workspace notices only create known routes from UUID targets", () => {
  const row = { id, createdAt: new Date().toISOString(), readAt: null };
  assert.equal(
    notice({
      ...row,
      body: JSON.stringify({
        kind: "workspace",
        ticketId: id,
        title: "Phiếu",
        body: "Có phản hồi",
        url: "https://evil.test",
      }),
    }).workspacePath,
    "/support?ticket=" + id,
  );
  assert.equal(
    notice({
      ...row,
      body: JSON.stringify({
        kind: "workspace",
        ticketId: "javascript:bad",
        url: "https://evil.test",
      }),
    }).workspacePath,
    undefined,
  );
});
test("changed official policy version requires a fresh checkout confirmation", () => {
  const q = {
    revision: 1,
    groups: [],
    input: { code: "" },
    discount: 0,
    shipping: 0,
    extraFees: 0,
    total: 0,
    issues: [],
    policies: [],
  } as unknown as CheckoutQuote;
  const next = {
    ...q,
    policies: [
      {
        id,
        version: 1,
        key: "terms",
        title: "T",
        body: "B",
        owner: "O",
        effectiveAt: new Date().toISOString(),
      },
    ],
  };
  assert.match(quoteChanges(q, next).join(" "), /Chính sách/);
  assert.deepEqual(quoteChanges(q, q), []);
});
test("payout requires actual password reauthentication, valid original session and server key; only masked data returned", async () => {
  const saved = process.env.PAYOUT_DATA_KEY;
  process.env.PAYOUT_DATA_KEY = randomBytes(32).toString("base64");
  let signouts = 0,
    writes = 0,
    encrypted = "";
  const ctx = {
    id: () => id,
    shop: async () => ({ id, owner_id: id }),
    tx: async (_actor: string, fn: Function) =>
      fn({
        query: async (sql: string, args: unknown[]) => {
          writes++;
          if (sql.startsWith("INSERT INTO enab.payout_account")) {
            encrypted = String(args[1]);
            return { rows: [{ id, masked_label: args[2] }] };
          }
          return { rows: [] };
        },
      }),
    audit: async () => {},
    notify: async () => {},
  } as unknown as WorkspaceContext;
  const provider =
    (userId: string, error: unknown = null) =>
    () =>
      ({
        auth: {
          signInWithPassword: async () => ({
            data: { user: { id: userId } },
            error,
          }),
          signOut: async () => {
            signouts++;
          },
        },
      }) as unknown as ReturnType<typeof providerClient>;
  const auth = {
      id,
      user: { id, email: "fixture@example.test" },
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    } as AuthContext,
    input = {
      bankName: "Bank",
      accountNumber: "1234567890",
      password: "never logged",
    };
  try {
    await assert.rejects(
      new WorkspaceShops(ctx, provider(other)).savePayout(auth, id, input),
      denied(400),
    );
    assert.equal(writes, 0);
    await assert.rejects(
      new WorkspaceShops(ctx, provider(id)).savePayout(
        { ...auth, expiresAt: new Date(0).toISOString() },
        id,
        input,
      ),
      denied(401),
    );
    assert.equal(writes, 0);
    const result = await new WorkspaceShops(ctx, provider(id)).savePayout(
      auth,
      id,
      input,
    );
    assert.equal(result.masked_label, "Bank · •••• 7890");
    assert.equal(JSON.stringify(result).includes(input.accountNumber), false);
    assert.equal(encrypted.startsWith("enc:v1:"), true);
    assert.equal(encrypted.includes(input.accountNumber), false);
    assert.equal(signouts, 2);
  } finally {
    if (saved === undefined) delete process.env.PAYOUT_DATA_KEY;
    else process.env.PAYOUT_DATA_KEY = saved;
  }
});
