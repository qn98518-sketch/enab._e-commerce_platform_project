import {
  Inject,
  Injectable,
  ForbiddenException,
  ConflictException,
} from "@nestjs/common";
import { eq, and, sql, isNull, gt } from "drizzle-orm";
import { z } from "zod";
import { Database } from "../database/database";
import { drafts, delegations, memberships } from "../database/schema";
import { PolicyService } from "../authorization/policy.service";
import { Context, Tx, record } from "./audit";
import { draft, edit } from "./contracts";
import { permits } from "./grant";
type Draft = typeof drafts.$inferSelect;
@Injectable()
export class DraftService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(PolicyService) private readonly policy: PolicyService,
  ) {}

  async create(ctx: Context, input: z.infer<typeof draft>): Promise<Draft> {
    return this.database.db.transaction(async (tx) => {
      await this.policy.requireMembership(
        ctx.actor.userId,
        input.storeId,
        ["owner"],
        tx,
      );
      const [row] = await tx
        .insert(drafts)
        .values(input)
        .onConflictDoNothing()
        .returning();
      if (!row) throw new ConflictException();
      await record(tx, ctx, "draft", row.id, "draft.created", {
        revision: row.revision,
      });
      return row;
    });
  }

  // All reads and mutations involving grants serialize on this same draft row.
  async lock(tx: Tx, id: string): Promise<Draft> {
    const [row] = await tx
      .select()
      .from(drafts)
      .where(eq(drafts.id, id))
      .for("update");
    if (!row) throw new ForbiddenException();
    return row;
  }
  async ownerDraft(tx: Tx, userId: string, id: string): Promise<Draft> {
    const row = await this.lock(tx, id);
    await this.policy.requireMembership(userId, row.storeId, ["owner"], tx);
    return row;
  }
  private async authorize(
    tx: Tx,
    userId: string,
    row: Draft,
    write: boolean,
  ): Promise<string | null> {
    const [owner] = await tx
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.userId, userId),
          eq(memberships.storeId, row.storeId),
          eq(memberships.role, "owner"),
        ),
      );
    if (owner) return null;
    if (row.completedAt) throw new ForbiddenException();
    const grants = await tx
      .select({ id: delegations.id, permission: delegations.permission })
      .from(delegations)
      .innerJoin(
        memberships,
        and(
          eq(memberships.userId, delegations.ownerId),
          eq(memberships.storeId, row.storeId),
          eq(memberships.role, "owner"),
        ),
      )
      .where(
        and(
          eq(delegations.draftId, row.id),
          eq(delegations.supporterId, userId),
          isNull(delegations.revokedAt),
          isNull(delegations.completedAt),
          gt(delegations.expiresAt, sql`clock_timestamp()`),
        ),
      );
    const grant = grants.find((g) =>
      permits(g.permission, write ? "draft.edit" : "draft.read"),
    );
    if (!grant) throw new ForbiddenException();
    return grant.id;
  }
  async read(ctx: Context, id: string): Promise<Draft> {
    return this.database.db.transaction(async (tx) => {
      const row = await this.lock(tx, id);
      const grant = await this.authorize(tx, ctx.actor.userId, row, false);
      if (grant)
        await record(tx, ctx, "delegation", grant, "draft.viewed", {
          revision: row.revision,
        });
      return row;
    });
  }
  async update(
    ctx: Context,
    id: string,
    input: z.infer<typeof edit>,
  ): Promise<Draft> {
    return this.database.db.transaction(async (tx) => {
      const row = await this.lock(tx, id);
      const grant = await this.authorize(tx, ctx.actor.userId, row, true);
      if (row.completedAt || row.revision !== input.revision)
        throw new ConflictException();
      const [saved] = await tx
        .update(drafts)
        .set({ ...input, revision: row.revision + 1 })
        .where(eq(drafts.id, id))
        .returning();
      if (!saved) throw new ConflictException();
      const snapshot = (d: Draft) => ({
        revision: d.revision,
        name: d.name,
        description: d.description,
        alt: d.alt,
      });
      await record(
        tx,
        ctx,
        grant ? "delegation" : "draft",
        grant ?? id,
        "draft.updated",
        snapshot(saved),
        snapshot(row),
      );
      return saved;
    });
  }
  async complete(ctx: Context, id: string, revision: number): Promise<Draft> {
    return this.database.db.transaction(async (tx) => {
      const row = await this.ownerDraft(tx, ctx.actor.userId, id);
      if (row.completedAt || row.revision !== revision)
        throw new ConflictException();
      const completedAt = new Date();
      const [saved] = await tx
        .update(drafts)
        .set({ completedAt })
        .where(eq(drafts.id, id))
        .returning();
      if (!saved) throw new ConflictException();
      const closed = await tx
        .update(delegations)
        .set({ completedAt, tokenHash: null })
        .where(
          and(
            eq(delegations.draftId, id),
            isNull(delegations.revokedAt),
            isNull(delegations.completedAt),
            sql`coalesce(${delegations.expiresAt},${delegations.inviteUntil}) > clock_timestamp()`,
          ),
        )
        .returning({ id: delegations.id });
      for (const grant of closed)
        await record(tx, ctx, "delegation", grant.id, "delegation.completed", {
          revision,
        });
      await record(tx, ctx, "draft", id, "draft.completed", { revision });
      return saved;
    });
  }
}
