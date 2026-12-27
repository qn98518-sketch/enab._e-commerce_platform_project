import "reflect-metadata";
import { createPool } from "../src/database";
import { WorkspaceContext } from "../src/workspace/context";
import { CommunityBoard } from "../src/community/board";
import { CommunityService } from "../src/community/service";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import type { Pool } from "pg";
async function test() {
  const pool = createPool();
  const c = await pool.connect();
  try {
    assert.equal(
      (await c.query("select current_user as role")).rows[0].role,
      "enab_app",
    );
    await c.query("BEGIN");
    const client = {
      async query(sql: string, params?: unknown[]) {
        if (sql.startsWith("BEGIN")) return c.query("SAVEPOINT board_test");
        if (sql === "COMMIT") return c.query("RELEASE SAVEPOINT board_test");
        if (sql === "ROLLBACK") {
          await c.query("ROLLBACK TO SAVEPOINT board_test");
          return c.query("RELEASE SAVEPOINT board_test");
        }
        try {
          return await c.query(sql, params);
        } catch (e) {
          console.error(
            "SQL failed",
            sql.slice(0, 65),
            (e as Error).message.slice(0, 100),
          );
          throw e;
        }
      },
      release() {},
    };
    const ctx = new WorkspaceContext({
      connect: async () => client,
    } as unknown as Pool);
    const board = new CommunityBoard(ctx),
      service = new CommunityService(ctx);
    const actors = (
      await c.query(
        "SELECT id FROM enab.account WHERE status='active' AND closed_at IS NULL AND enab.has_permission(id,'admin.community.manage') AND enab.has_permission(id,'admin.community.read') ORDER BY id LIMIT 2",
      )
    ).rows;
    const [a, b] = actors.map((r) => r.id);
    assert.ok(a && b && a !== b, "Need two existing QA moderators");
    const publicFeed = await board.browse(null, {});
    assert.ok(Array.isArray(publicFeed.posts));
    console.log("public feed PASS");
    const body = {
      title: "Community regression",
      body: "Temporary fixture, rollback only",
      kind: "post",
      requestKey: randomUUID(),
      parentId: null,
      groupId: null,
      topicId: null,
      targetAccountId: null,
    };
    const post = await service.create(a, body);
    const query = { post: post.id };
    assert.equal((await board.browse(null, query)).posts.length, 0);
    assert.ok((await board.queue(b)).records.find((r) => r.id === post.id));
    await service.moderate(b, post.id, {
      action: "publish",
      revision: 0,
      reason: "Rollback test",
      requestKey: randomUUID(),
    });
    const [published] = (await board.browse(null, query)).posts;
    assert.ok(published);
    assert.equal(published.author_id, a);
    assert.ok("avatarUrl" in published);
    for (const key of [
      "avatar_key",
      "avatar_updated",
      "avatar_subject",
      "auth_subject",
      "email",
    ])
      assert.ok(!(key in published));
    console.log("public author avatar contract PASS");
    const key = randomUUID();
    for (const kind of ["like", "save", "like"])
      await board.react(a, post.id, {
        kind,
        on: true,
        requestKey: kind === "like" ? key : randomUUID(),
      });
    const first = (await board.browse(a, query)).posts[0],
      second = (await board.browse(b, query)).posts[0];
    assert.ok(first.saved && first.liked && first.likes === 1);
    assert.ok(!second.saved && !second.liked && second.likes === 1);
    await c.query("select set_config('enab.actor_id',$1,true)", [b]);
    assert.equal(
      (
        await c.query(
          "select 1 from enab.community_interaction where post_id=$1 and kind='save'",
          [post.id],
        )
      ).rowCount,
      0,
    );
    assert.equal(
      (
        await c.query(
          "delete from enab.community_interaction where post_id=$1",
          [post.id],
        )
      ).rowCount,
      0,
    );
    for (const kind of ["like", "save"])
      await board.react(a, post.id, {
        kind,
        on: false,
        requestKey: randomUUID(),
      });
    assert.equal((await board.browse(a, query)).posts[0].likes, 0);
    assert.equal(
      (await board.browse(a, { ...query, sort: "saved" })).posts.length,
      0,
    );
    assert.ok((await board.mine(a)).manage);
    console.log("private saves, shared like counts, retry and removal PASS");
    const group = await service.create(a, {
      ...body,
      kind: "group",
      requestKey: randomUUID(),
    });
    await service.moderate(b, group.id, {
      action: "publish",
      revision: 0,
      reason: "Rollback test",
      requestKey: randomUUID(),
    });
    for (const action of ["join", "leave"]) {
      await service.membership(a, group.id, {
        action,
        requestKey: randomUUID(),
      });
      assert.equal(
        (await board.mine(a)).groups.includes(group.id),
        action === "join",
      );
    }
    const comment = await service.create(a, {
      ...body,
      kind: "comment",
      parentId: post.id,
      requestKey: randomUUID(),
    });
    await service.moderate(b, comment.id, {
      action: "publish",
      revision: 0,
      reason: "Rollback test",
      requestKey: randomUUID(),
    });
    const { comments } = await board.browse(null, query);
    assert.equal(comments.length, 1);
    assert.equal(comments[0].avatarUrl, published.avatarUrl);
    assert.ok(!("avatar_subject" in comments[0]));
    await service.moderate(b, post.id, {
      action: "hide",
      revision: 1,
      reason: "Rollback test",
      requestKey: randomUUID(),
    });
    assert.equal((await board.browse(null, query)).comments.length, 0);
    console.log("groups, comments, moderation PASS");
  } finally {
    await c.query("ROLLBACK");
    c.release();
    await pool.end();
    console.log("ROLLBACK");
  }
}
test().catch((e) => {
  console.error(e.code ?? e.name, String(e.message).slice(0, 160));
  process.exitCode = 1;
});
