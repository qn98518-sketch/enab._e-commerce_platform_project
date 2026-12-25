import "reflect-metadata";
import assert from "node:assert/strict";
import test, { after } from "node:test";
import { HttpException } from "@nestjs/common";
import type { PoolClient } from "pg";
import sharp from "sharp";
import { avatarUploadSchema, avatarMaxBytes } from "@enab/shared/account";
import {
  accountAvatarUrl,
  avatarKey,
  prepareAvatar,
  saveAvatar,
  type AvatarStore,
} from "../src/account-avatar";
import type { AuthContext } from "../src/auth-context";
const previous = process.env.SUPABASE_URL;
process.env.SUPABASE_URL = "https://abcdefghijklmnopqrst.supabase.co";
after(() => {
  if (previous === undefined) delete process.env.SUPABASE_URL;
  else process.env.SUPABASE_URL = previous;
});
const subject = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const denied = (n: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === n;
const actor = {
  id: other,
  token: "synthetic-test-only",
  user: { id: subject },
} as AuthContext;

test("avatar input is strict, canonical, bounded and rejects fake MIME/SVG", async () => {
  assert.equal(
    avatarUploadSchema.safeParse({
      mimeType: "image/png",
      dataBase64: "aaaa",
      accountId: other,
    }).success,
    false,
  );
  assert.equal(
    avatarUploadSchema.safeParse({
      mimeType: "image/svg+xml",
      dataBase64: "aaaa",
    }).success,
    false,
  );
  assert.equal(
    avatarUploadSchema.safeParse({
      mimeType: "image/png",
      dataBase64: "a".repeat(4 * Math.ceil(avatarMaxBytes / 3) + 1),
    }).success,
    false,
  );
  for (const body of [
    { mimeType: "image/png", dataBase64: "a===" },
    {
      mimeType: "image/png",
      dataBase64: Buffer.from("<svg/>").toString("base64"),
    },
    {
      mimeType: "image/webp",
      dataBase64: Buffer.from("not an image").toString("base64"),
    },
  ])
    await assert.rejects(prepareAvatar(body), denied(400));
  const png = await sharp({
    create: { width: 2, height: 2, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  await assert.rejects(
    prepareAvatar({
      mimeType: "image/jpeg",
      dataBase64: png.toString("base64"),
    }),
    denied(400),
  );
  const huge = await sharp({
    create: { width: 4000, height: 4000, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  await assert.rejects(
    prepareAvatar({
      mimeType: "image/png",
      dataBase64: huge.toString("base64"),
    }),
    denied(400),
  );
});
test("avatar is center-cropped to small static WebP and strips private metadata", async () => {
  const input = await sharp({
    create: { width: 800, height: 400, channels: 3, background: "blue" },
  })
    .withMetadata()
    .jpeg()
    .toBuffer();
  const image = await prepareAvatar({
    mimeType: "image/jpeg",
    dataBase64: input.toString("base64"),
  });
  const meta = await sharp(image).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.width, 256);
  assert.equal(meta.height, 256);
  assert.equal(meta.exif, undefined);
  assert.equal(meta.icc, undefined);
  assert.ok(image.length <= 128 * 1024);
});
test("public avatar URLs are only the current identity's fixed object with millisecond cache revision", () => {
  const at = new Date("2026-12-20T01:02:03.123Z");
  assert.equal(accountAvatarUrl(null, at, subject), null);
  assert.equal(accountAvatarUrl(avatarKey(other), at, subject), null);
  assert.equal(
    accountAvatarUrl("https://outside.invalid/a.webp", at, subject),
    null,
  );
  assert.equal(accountAvatarUrl("../outside", at, subject), null);
  assert.equal(
    accountAvatarUrl(avatarKey(subject), at, subject),
    `https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/account-avatars/${subject}/avatar.webp?v=${at.getTime()}`,
  );
  assert.notEqual(
    accountAvatarUrl(avatarKey(subject), at, subject),
    accountAvatarUrl(avatarKey(subject), new Date(at.getTime() + 1), subject),
  );
});
test("avatar writes use the verified actor, one bounded object and sanitized WebP; remove restores null", async () => {
  const queries: { sql: string; values?: unknown[] }[] = [],
    uploads: string[] = [],
    removed: string[][] = [];
  const c = {
    query: async (sql: string, values?: unknown[]) => {
      queries.push({ sql, values });
      return { rowCount: 1, rows: [{ updated_at: new Date() }] };
    },
  } as unknown as PoolClient;
  const store: AvatarStore = {
    upload: async (path, _bytes, options) => {
      uploads.push(path);
      assert.equal(options.contentType, "image/webp");
      assert.equal(options.upsert, true);
      return { error: null };
    },
    remove: async (paths) => {
      removed.push(paths);
      return { error: null };
    },
  };
  assert.ok(
    (await saveAvatar(c, actor, Buffer.from("sanitized-fixture"), store))
      .avatarUrl,
  );
  assert.equal(queries[0].values?.[0], actor.id);
  assert.equal(queries[0].values?.[1], avatarKey(subject));
  assert.deepEqual(uploads, [avatarKey(subject)]);
  assert.equal((await saveAvatar(c, actor, null, store)).avatarUrl, null);
  assert.deepEqual(removed, [[avatarKey(subject)]]);
  await assert.rejects(
    saveAvatar(c, actor, Buffer.from("fixture"), {
      ...store,
      upload: async () => ({
        error: { message: "sensitive upstream details" },
      }),
    }),
    (e) => denied(503)(e) && !(e as Error).message.includes("sensitive"),
  );
});
