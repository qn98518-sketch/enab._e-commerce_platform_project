import { openPrivate, sealPrivate } from "../security/seal";
import { ConflictException, Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { AuthRequest } from "../auth/auth.guard";
import { instant, one, operator, rows } from "../common/commerce";
import { Database } from "../database/database";
import { Tx } from "../seller/audit";

const code = z.string().regex(/^[a-z0-9][a-z0-9.-]{0,79}$/);
export const choice = z.strictObject({ purpose: code, version: code });
export const approval = z.strictObject({
  deleteAt: instant,
  hold: z
    .strictObject({
      reason: z.string().trim().min(1).max(300),
      reviewAt: instant,
    })
    .nullable(),
});
export const cleanup = z.strictObject({
  cutoff: instant,
  dryRun: z.boolean().default(true),
});
export type Choice = z.infer<typeof choice>;
export type Approval = z.infer<typeof approval>;
export type Cleanup = z.infer<typeof cleanup>;

async function audit(
  tx: Tx,
  req: AuthRequest,
  event: string,
  id?: string,
  count?: number,
) {
  await tx.execute(sql`insert into audit_events(actor_id, request_id, target_type, target_id, action, after_data)
    values (${req.actor.userId}, ${req.requestId}, 'consent', ${id ?? null}, ${event},
      ${count === undefined ? null : JSON.stringify({ count })}::jsonb)`);
}

@Injectable()
export class PrivacyService {
  constructor(@Inject(Database) private readonly database: Database) {}

  list(req: AuthRequest) {
    return this.database.db.transaction(async (tx) => ({
      policies: await rows(
        tx,
        sql`select purpose, version from privacy_policies where current order by purpose`,
      ),
      entries: await rows(
        tx,
        sql`select id, purpose, version, granted_at as "grantedAt", withdrawn_at as "withdrawnAt"
        from privacy_consents where user_id=${req.actor.userId} order by granted_at desc, id desc limit 100`,
      ),
    }));
  }

  grant(req: AuthRequest, policy: Choice) {
    return this.database.db.transaction(async (tx) => {
      const offered = await rows(
        tx,
        sql`select 1 from privacy_policies
        where purpose=${policy.purpose} and version=${policy.version} and current`,
      );
      if (offered.length !== 1) throw new ConflictException();
      const [created] = await rows<{ id: string }>(
        tx,
        sql`insert into privacy_consents(user_id, purpose, version)
        values(${req.actor.userId}, ${policy.purpose}, ${policy.version})
        on conflict (user_id, purpose, version) where withdrawn_at is null do nothing
        returning id, purpose, version, granted_at as "grantedAt", withdrawn_at as "withdrawnAt"`,
      );
      if (created) {
        await audit(tx, req, "consent.granted", created.id);
        return created;
      }
      return one(
        tx,
        sql`select id, purpose, version, granted_at as "grantedAt", withdrawn_at as "withdrawnAt"
        from privacy_consents where user_id=${req.actor.userId} and purpose=${policy.purpose}
          and version=${policy.version} and withdrawn_at is null`,
      );
    });
  }

  withdraw(req: AuthRequest, id: string) {
    return this.database.db.transaction(async (tx) => {
      const changed = await rows(
        tx,
        sql`update privacy_consents set withdrawn_at=clock_timestamp()
        where id=${id} and user_id=${req.actor.userId} and withdrawn_at is null
        returning id, purpose, version, granted_at as "grantedAt", withdrawn_at as "withdrawnAt"`,
      );
      if (changed[0]) {
        await audit(tx, req, "consent.withdrawn", id);
        return changed[0];
      }
      return one(
        tx,
        sql`select id, purpose, version, granted_at as "grantedAt", withdrawn_at as "withdrawnAt"
        from privacy_consents where id=${id} and user_id=${req.actor.userId}`,
      );
    });
  }

  review(req: AuthRequest, id: string) {
    return this.database.db.transaction(async (tx) => {
      await operator(tx, req, "operations");
      const plan = await one<{
        deleteAt: Date | null;
        reviewAt: Date | null;
        reason: string | null;
      }>(
        tx,
        sql`select delete_at as "deleteAt", review_at as "reviewAt", hold_reason as reason
          from privacy_consents where id=${id} and withdrawn_at is not null`,
      );
      await audit(tx, req, "consent.retention_viewed", id);
      return {
        ...plan,
        reason: plan.reason
          ? openPrivate(
              Buffer.from(plan.reason, "base64"),
              "hold:" + id.toLowerCase(),
            ).toString()
          : null,
      };
    });
  }

  approve(req: AuthRequest, id: string, plan: Approval) {
    return this.database.db.transaction(async (tx) => {
      await operator(tx, req, "operations");
      const changed = await rows(
        tx,
        sql`update privacy_consents
        set delete_at=${plan.deleteAt}::timestamptz, hold_reason=${plan.hold ? sealPrivate(Buffer.from(plan.hold.reason), "hold:" + id.toLowerCase()).toString("base64") : null},
            review_at=${plan.hold?.reviewAt ?? null}::timestamptz
        where id=${id} and withdrawn_at is not null and ${plan.deleteAt}::timestamptz >= withdrawn_at
          and (${plan.hold?.reviewAt ?? null}::timestamptz is null or ${plan.hold?.reviewAt ?? null}::timestamptz > clock_timestamp())
        returning id, delete_at as "deleteAt", (hold_reason is not null) as held, review_at as "reviewAt"`,
      );
      if (!changed[0]) throw new ConflictException();
      await audit(
        tx,
        req,
        plan.hold ? "consent.held" : "consent.retention_approved",
        id,
      );
      return changed[0];
    });
  }

  cleanup(req: AuthRequest, plan: Cleanup) {
    return this.database.db.transaction(async (tx) => {
      await operator(tx, req, "operations");
      const eligible = sql`select id from privacy_consents where withdrawn_at is not null
        and delete_at <= least(${plan.cutoff}::timestamptz, clock_timestamp())
        and hold_reason is null order by delete_at, id limit 100`;
      if (plan.dryRun) {
        const result = await rows(tx, eligible);
        return { dryRun: true, eligible: result.length };
      }
      const result = await rows(
        tx,
        sql`with due as (${eligible} for update skip locked)
        delete from privacy_consents as c using due where c.id=due.id returning c.id`,
      );
      if (result.length)
        await audit(
          tx,
          req,
          "consent.retention_cleanup",
          undefined,
          result.length,
        );
      return { dryRun: false, deleted: result.length };
    });
  }
}
