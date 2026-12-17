import { randomBytes, randomUUID } from "node:crypto";
import { INestApplication } from "@nestjs/common";
import sharp from "sharp";
import request from "supertest";
import { createApp } from "../src/bootstrap";
import { hashToken } from "../src/auth/session.service";
import { localPool } from "../src/database/database";
import { openPrivate } from "../src/security/seal";
import { sanitizeImage, uploadBytes } from "../src/uploads/image";

const pool = localPool(true);
const runtime = localPool();
const owner = randomUUID();
const other = randomUUID();
const store = randomUUID();
const draft = randomUUID();
const ownerToken = randomBytes(32).toString("hex");
const otherToken = randomBytes(32).toString("hex");
let app: INestApplication;
let sample: Buffer;

beforeAll(async () => {
  await pool.query("insert into users(id) values($1),($2)", [owner, other]);
  await pool.query(
    "insert into stores(id,name) values($1,'draft upload shop')",
    [store],
  );
  await pool.query(
    "insert into memberships(user_id,store_id,role) values($1,$2,'owner'),($3,$2,'staff')",
    [owner, store, other],
  );
  for (const [accountId, token] of [
    [owner, ownerToken],
    [other, otherToken],
  ]) {
    await pool.query(
      "insert into local_sessions(digest,user_id,expires_at) values($1,$2,now()+interval '1 hour')",
      [hashToken(token!), accountId],
    );
  }
  await pool.query(
    "insert into seller_drafts(id,store_id,name) values($1,$2,'Draft')",
    [draft, store],
  );
  sample = await sharp({
    create: { width: 20, height: 10, channels: 3, background: "#00574f" },
  })
    .withExif({ IFD0: { Artist: "Private author metadata" } })
    .jpeg()
    .toBuffer();
  app = await createApp();
  await app.init();
});

afterAll(async () => {
  await app?.close();
  try {
    await pool.query("delete from audit_events where actor_id in ($1,$2)", [owner, other]);
    await pool.query("delete from seller_drafts where id=$1", [draft]);
    await pool.query("delete from memberships where store_id=$1", [store]);
    await pool.query("delete from stores where id=$1", [store]);
    await pool.query("delete from local_sessions where user_id in ($1,$2)", [
      owner,
      other,
    ]);
    await pool.query("delete from users where id in ($1,$2)", [owner, other]);
  } finally {
    await Promise.all([pool.end(), runtime.end()]);
  }
});

const url = "/api/seller/drafts/" + draft + "/image-uploads";
const upload = (token = ownerToken) =>
  request(app.getHttpServer())
    .post(url)
    .set("Authorization", "Bearer " + token);

it("checks ownership before buffering an upload and rejects oversized or unsupported images", async () => {
  const nonImage = Buffer.from("ordinary text file", "utf8");
  await upload(otherToken)
    .attach("image", nonImage, {
      filename: "file.jpg",
      contentType: "image/jpeg",
    })
    .expect(403);
  await upload()
    .attach("image", nonImage, {
      filename: "file.jpg",
      contentType: "image/jpeg",
    })
    .expect(415);
  await upload()
    .attach("image", sample, { filename: "file.png", contentType: "image/png" })
    .expect(415);
  await upload()
    .attach("image", Buffer.alloc(uploadBytes + 1), {
      filename: "file.jpg",
      contentType: "image/jpeg",
    })
    .expect(413);
  expect(
    (
      await pool.query("select id from draft_image_uploads where draft_id=$1", [
        draft,
      ])
    ).rowCount,
  ).toBe(0);
});

it("removes metadata before encrypting and holds the owner's image in private quarantine", async () => {
  expect((await sharp(sample).metadata()).exif).toBeDefined();
  const normalized = await sanitizeImage(sample, "image/jpeg");
  const meta = await sharp(normalized).metadata();
  expect(meta).toMatchObject({ format: "webp", width: 20, height: 10 });
  expect(meta.exif).toBeUndefined();
  const accepted = await upload()
    .attach("image", sample, {
      filename: "private-original-name.jpg",
      contentType: "image/jpeg",
    })
    .expect(201);
  const id = accepted.body.data.id;
  expect(accepted.body.data).toEqual({
    id: expect.any(String),
    status: "quarantined",
  });
  const result = await pool.query<{ ciphertext: Buffer }>(
    "select ciphertext from draft_image_uploads where id=$1",
    [id],
  );
  expect(result.rows[0]?.ciphertext).toBeInstanceOf(Buffer);
  expect(result.rows[0]?.ciphertext.includes(normalized)).toBe(false);
  const decrypted = openPrivate(
    result.rows[0]!.ciphertext,
    "draft-image:" + draft + ":" + id,
  );
  expect(decrypted.equals(normalized)).toBe(true);
  await expect(
    runtime.query("select ciphertext from draft_image_uploads"),
  ).rejects.toMatchObject({ code: "42501" });
  await request(app.getHttpServer())
    .get(url + "/" + id)
    .set("Authorization", "Bearer " + ownerToken)
    .expect(404);
  const logs = await pool.query(
    "select action, after_data from audit_events where result='success' and actor_id=$1 and target_id=$2",
    [owner, draft],
  );
  expect(logs.rows).toEqual([
    { action: "draft.image_quarantined", after_data: { imageId: id } },
  ]);
});

it("rejects completed drafts", async () => {
  await pool.query("update seller_drafts set completed_at=now() where id=$1", [
    draft,
  ]);
  await upload()
    .attach("image", sample, {
      filename: "file.jpg",
      contentType: "image/jpeg",
    })
    .expect(403);
});
