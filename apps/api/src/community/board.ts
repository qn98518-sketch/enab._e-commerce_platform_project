import { ConflictException } from "@nestjs/common";
import { z } from "zod";
import { accountAvatarUrl } from "../account-avatar";
import { validate } from "../account";
import { WorkspaceContext } from "../workspace/context";
import { communityCommand } from "./command";

const browse = z
  .object({
    post: z.uuid().optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    q: z.string().trim().max(120).default(""),
    group: z.uuid().optional(),
    author: z.uuid().optional(),
    sort: z
      .enum(["new", "popular", "following", "saved", "all"])
      .default("all"),
  })
  .strict();
const visible = `p.kind='post' AND p.status='published' AND (p.group_id IS NULL OR EXISTS(SELECT 1 FROM enab.community_record g WHERE g.id=p.group_id AND g.kind='group' AND g.status='published'))`;
const byline = `coalesce(nullif(CASE WHEN a.status='active' AND a.closed_at IS NULL AND strpos(a.display_name,'@')=0 THEN a.display_name END,''),'Thành viên enab') AS author,
 CASE WHEN a.status='active' AND a.closed_at IS NULL THEN a.avatar_key END AS avatar_key,
 a.updated_at AS avatar_updated, a.auth_subject AS avatar_subject,
 enab.community_author_tags(a.id) AS author_tags`;

type AuthorRow = {
  author_id: string;
  author: string;
  avatar_key: string | null;
  avatar_updated: Date | null;
  avatar_subject: string | null;
  author_tags?: string[];
};
type FeedRow = AuthorRow & {
  saved: boolean;
  liked: boolean;
  likes: number;
  comments: number;
};
function withAvatar<T extends AuthorRow>({
  avatar_key,
  avatar_updated,
  avatar_subject,
  ...entry
}: T) {
  const issuer = process.env.SUPABASE_URL?.replace(/\/$/, "") + "/auth/v1:";
  const subject = avatar_subject?.startsWith(issuer)
    ? avatar_subject.slice(issuer.length)
    : "";
  return {
    ...entry,
    avatarUrl: accountAvatarUrl(avatar_key, avatar_updated, subject),
  };
}
export class CommunityBoard {
  constructor(readonly ctx: WorkspaceContext) {}
  async browse(actor: string | null, raw: unknown) {
    const q = validate(browse, raw);
    const read = async (c: import("pg").PoolClient) => {
      const directory = (
        await c.query(
          `SELECT id,kind,title,body,created_at,
 CASE WHEN kind='group' THEN enab.community_group_member_count(id) ELSE 0 END AS member_count
 FROM enab.community_record WHERE (kind IN ('group','topic') AND status='published') OR (kind IN ('mentor','partner') AND status='approved')
 ORDER BY CASE WHEN kind='group' THEN enab.community_group_member_count(id) ELSE 0 END DESC,title,id LIMIT 500`,
        )
      ).rows;
      const rows = (
        await c.query<FeedRow>(
          `WITH feed AS (SELECT p.id,p.title,p.body,p.created_at,p.group_id,p.topic_id,p.author_id,${byline},
 (SELECT count(*)::int FROM enab.community_interaction i WHERE i.post_id=p.id AND kind='like') likes,
 (SELECT count(*)::int FROM enab.community_record r WHERE r.parent_id=p.id AND r.kind='comment' AND r.status='published') comments,
 EXISTS(SELECT FROM enab.community_interaction i WHERE i.account_id=$1 AND i.post_id=p.id AND kind='save') saved,
 EXISTS(SELECT FROM enab.community_interaction i WHERE i.account_id=$1 AND i.post_id=p.id AND kind='like') liked,
 EXISTS(SELECT FROM enab.community_membership m WHERE m.group_id=p.group_id AND m.account_id=$1 AND m.status='active') following
 FROM enab.community_record p LEFT JOIN enab.account a ON a.id=p.author_id WHERE ${visible}
 AND ($2::uuid IS NULL OR p.id=$2) AND ($3::uuid IS NULL OR p.group_id=$3) AND ($4::uuid IS NULL OR p.author_id=$4)
 AND ($5='' OR strpos(lower(p.title||' '||p.body),lower($5))>0))
 SELECT * FROM feed WHERE ($6<>'following' OR following) AND ($6<>'saved' OR saved)
 ORDER BY CASE WHEN $6='popular' THEN likes+comments WHEN $6='all' AND following THEN 1 ELSE 0 END DESC,created_at DESC,id LIMIT 13 OFFSET $7`,
          [
            actor,
            q.post ?? null,
            q.group ?? null,
            q.author ?? null,
            q.q,
            q.sort,
            (q.page - 1) * 12,
          ],
        )
      ).rows;
      const comments =
        q.post && rows.length
          ? (
              await c.query<AuthorRow>(
                `SELECT r.id,r.body,r.created_at,r.author_id,${byline} FROM enab.community_record r LEFT JOIN enab.account a ON a.id=r.author_id WHERE r.parent_id=$1 AND r.kind='comment' AND r.status='published' ORDER BY r.created_at,r.id LIMIT 500`,
                [q.post],
              )
            ).rows
          : [];
      const lives = (
        await c.query(
          `SELECT id,title,description,starts_at,ends_at,status FROM enab.community_live WHERE status IN ('approved','live','paused','ended') ORDER BY starts_at DESC LIMIT 100`,
        )
      ).rows;
      return {
        directory,
        posts: rows.slice(0, 12).map(withAvatar),
        more: rows.length > 12,
        comments: comments.map(withAvatar),
        lives,
      };
    };
    if (actor) return this.ctx.tx(actor, read);
    const c = await this.ctx.pool.connect();
    try {
      await c.query("BEGIN READ ONLY");
      await c.query("SELECT set_config('enab.actor_id','',true)");
      const data = await read(c);
      await c.query("COMMIT");
      return data;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  }
  mine(actor: string) {
    return this.ctx.tx(actor, async (c) => {
      const manage =
        (await this.ctx.permission(c, actor, "admin.community.manage")) &&
        (await this.ctx.permission(c, actor, "admin.community.read"));
      return {
        manage,
        groups: (
          await c.query(
            "SELECT group_id FROM enab.community_membership WHERE account_id=$1 AND status='active'",
            [actor],
          )
        ).rows.map((r) => r.group_id),
        records: (
          await c.query(
            "SELECT id,kind,title,body,parent_id,status,reason,created_at FROM enab.community_record WHERE author_id=$1 ORDER BY updated_at DESC LIMIT 200",
            [actor],
          )
        ).rows,
        tags: (
          await c.query(
            "SELECT id,kind,status,reason,consent_until,valid_until,revision FROM enab.community_tag WHERE account_id=$1 ORDER BY created_at DESC",
            [actor],
          )
        ).rows,
        applications: (
          await c.query(
            "SELECT id,organization_name FROM enab.application WHERE applicant_id=$1 AND retired_at IS NULL AND status='approved' AND subject_type='organization'",
            [actor],
          )
        ).rows,
        lives: (
          await c.query(
            "SELECT id,title,status,starts_at,ends_at,reason FROM enab.community_live WHERE host_id=$1 ORDER BY starts_at DESC LIMIT 100",
            [actor],
          )
        ).rows,
        sanctions: (
          await c.query(
            "SELECT id,scope,reason,expires_at FROM enab.community_sanction WHERE account_id=$1 AND revoked_at IS NULL AND expires_at>now()",
            [actor],
          )
        ).rows,
      };
    });
  }
  queue(actor: string) {
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "admin.community.read");
      await this.ctx.require(c, actor, "admin.community.manage");
      return {
        records: (
          await c.query(
            `SELECT id,kind,title,body,status,parent_id,revision,author_id=$1 AS own,assigned_to=$1 AS assigned FROM enab.community_record WHERE status IN('submitted','assigned','published','approved','hidden') ORDER BY (status IN ('submitted','assigned')) DESC,updated_at DESC LIMIT 200`,
            [actor],
          )
        ).rows,
        tags: (
          await c.query(
            "SELECT id,kind,evidence_ref,consent_until,status,revision FROM enab.community_tag WHERE account_id<>$1 AND status IN('submitted','needs_info','approved') ORDER BY created_at DESC LIMIT 100",
            [actor],
          )
        ).rows,
        lives: (
          await c.query(
            "SELECT id,title,description,starts_at,ends_at,status,revision FROM enab.community_live WHERE host_id<>$1 AND status='submitted' ORDER BY starts_at LIMIT 100",
            [actor],
          )
        ).rows,
      };
    });
  }
  react(actor: string, id: string, raw: unknown) {
    const b = validate(
      z
        .object({
          kind: z.enum(["like", "save"]),
          on: z.boolean(),
          requestKey: z.uuid(),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) =>
      communityCommand(
        c,
        actor,
        b.requestKey,
        { method: "react", id, ...b },
        async () => {
          const post = this.ctx.id(id);
          await c.query(
            "SELECT pg_advisory_xact_lock_shared(hashtextextended($1,0))",
            ["community-record:" + post],
          );
          if (
            !(
              await c.query(
                `SELECT 1 FROM enab.community_record p WHERE p.id=$1 AND ${visible}`,
                [post],
              )
            ).rowCount
          )
            throw new ConflictException("Bài viết không còn hiển thị.");
          await c.query(
            b.on
              ? "INSERT INTO enab.community_interaction(account_id,post_id,kind) VALUES($1,$2,$3) ON CONFLICT DO NOTHING"
              : "DELETE FROM enab.community_interaction WHERE account_id=$1 AND post_id=$2 AND kind=$3",
            [actor, post, b.kind],
          );
          return { on: b.on };
        },
      ),
    );
  }
}
