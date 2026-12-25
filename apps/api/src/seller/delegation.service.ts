import { saveCredentials } from "../security/local-credentials";
import {
  Injectable,
  Inject,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import { eq, and, desc, isNull, sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { settings } from "../config";
import { Database } from "../database/database";
import {
  delegations,
  users,
  audits,
  drafts,
  memberships,
} from "../database/schema";
import { hashToken } from "../auth/session.service";
import { DraftService } from "./draft.service";
import { invitation, Page } from "./contracts";
import { Tx, Context, record, ownerEvent } from "./audit";
import { Grant, state, summary, Summary } from "./grant";

@Injectable()
export class DelegationService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(DraftService) private readonly draftService: DraftService,
  ) {}
  async invite(
    ctx: Context,
    input: z.infer<typeof invitation>,
  ): Promise<Summary> {
    const { INVITE_HOURS, GRANT_DAYS } = settings();
    if (!GRANT_DAYS.includes(input.days)) throw new BadRequestException();
    const ownerId = ctx.actor.userId;
    return this.database.db.transaction(async (tx) => {
      const row = await this.draftService.ownerDraft(
        tx,
        ownerId,
        input.draftId,
      );
      if (row.completedAt) throw new ConflictException();
      const [self] = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(eq(users.id, ownerId), eq(users.verifiedEmail, input.email)),
        );
      if (self) throw new BadRequestException();
      const [existing] = await tx
        .select({ id: delegations.id })
        .from(delegations)
        .where(
          and(
            eq(delegations.draftId, row.id),
            eq(delegations.email, input.email),
            isNull(delegations.revokedAt),
            isNull(delegations.completedAt),
            sql`coalesce(${delegations.expiresAt},${delegations.inviteUntil}) > clock_timestamp()`,
          ),
        );
      if (existing) throw new ConflictException();
      const localToken = randomBytes(32).toString("hex");
      const [created] = await tx
        .insert(delegations)
        .values({
          ...input,
          ownerId,
          tokenHash: hashToken(localToken),
          inviteUntil: new Date(Date.now() + INVITE_HOURS * 3600000),
        })
        .returning();
      if (!created) throw new ConflictException();
      await record(tx, ctx, "delegation", created.id, "delegation.invited", {
        draftId: row.id,
        permission: input.permission,
        days: input.days,
      });
      // Local stand-in for delivery to the invited helper. Never return the code to the owner.
      saveCredentials({ invitationId: created.id, token: localToken });
      return summary(created);
    });
  }
  private async lock(tx: Tx, id: string): Promise<Grant> {
    const [ref] = await tx
      .select({ draftId: delegations.draftId })
      .from(delegations)
      .where(eq(delegations.id, id));
    if (!ref) throw new ForbiddenException();
    await this.draftService.lock(tx, ref.draftId);
    const [grant] = await tx
      .select()
      .from(delegations)
      .where(eq(delegations.id, id));
    if (!grant) throw new ForbiddenException();
    return grant;
  }
  async accept(ctx: Context, id: string, token: string): Promise<Summary> {
    return this.database.db.transaction(async (tx) => {
      const grant = await this.lock(tx, id);
      const supporterId = ctx.actor.userId;
      const [recipient] = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(eq(users.id, supporterId), eq(users.verifiedEmail, grant.email)),
        );
      if (!recipient || supporterId === grant.ownerId)
        throw new ForbiddenException();
      if (state(grant) !== "pending") throw new ConflictException();
      if (grant.tokenHash !== hashToken(token)) throw new ForbiddenException();
      const row = await this.draftService.ownerDraft(
        tx,
        grant.ownerId,
        grant.draftId,
      );
      if (row.completedAt) throw new ConflictException();
      const acceptedAt = new Date();
      const [saved] = await tx
        .update(delegations)
        .set({
          supporterId,
          acceptedAt,
          expiresAt: new Date(acceptedAt.getTime() + grant.days * 86400000),
          tokenHash: null,
        })
        .where(
          and(
            eq(delegations.id, id),
            sql`${delegations.inviteUntil} > clock_timestamp()`,
          ),
        )
        .returning();
      if (!saved) throw new ConflictException();
      await record(tx, ctx, "delegation", id, "delegation.accepted", {
        expiresAt: saved.expiresAt,
      });
      return summary(saved);
    });
  }
  async revoke(ctx: Context, id: string, reason?: string): Promise<Summary> {
    return this.database.db.transaction(async (tx) => {
      const grant = await this.lock(tx, id);
      if (grant.ownerId !== ctx.actor.userId) throw new ForbiddenException();
      await this.draftService.ownerDraft(tx, ctx.actor.userId, grant.draftId);
      if (grant.revokedAt) return summary(grant);
      if (!["pending", "active"].includes(state(grant)))
        throw new ConflictException();
      const [saved] = await tx
        .update(delegations)
        .set({ revokedAt: new Date(), tokenHash: null })
        .where(eq(delegations.id, id))
        .returning();
      if (!saved) throw new ConflictException();
      await record(
        tx,
        ctx,
        "delegation",
        id,
        "delegation.revoked",
        { status: "revoked" },
        { status: state(grant) },
        reason,
      );
      return summary(saved);
    });
  }
  async list(ctx: Context, page: Page, id?: string): Promise<Summary[]> {
    const rows = await this.database.db
      .select({ grant: delegations })
      .from(delegations)
      .innerJoin(drafts, eq(delegations.draftId, drafts.id))
      .innerJoin(
        memberships,
        and(
          eq(memberships.storeId, drafts.storeId),
          eq(memberships.userId, delegations.ownerId),
          eq(memberships.role, "owner"),
        ),
      )
      .where(
        and(
          eq(delegations.ownerId, ctx.actor.userId),
          id ? eq(delegations.id, id) : undefined,
        ),
      )
      .orderBy(desc(delegations.createdAt), delegations.id)
      .limit(page.limit)
      .offset(page.offset);
    return rows.map((r) => summary(r.grant));
  }
  async detail(ctx: Context, id: string): Promise<Summary> {
    const [grant] = await this.list(ctx, { limit: 1, offset: 0 }, id);
    if (!grant) throw new ForbiddenException();
    return grant;
  }
  async history(
    ctx: Context,
    id: string,
    page: Page,
  ): Promise<(typeof audits.$inferSelect)[]> {
    await this.detail(ctx, id);
    const events = await this.database.db
      .select()
      .from(audits)
      .where(and(eq(audits.targetType, "delegation"), eq(audits.targetId, id)))
      .orderBy(desc(audits.createdAt), audits.id)
      .limit(page.limit)
      .offset(page.offset);
    return events.map(ownerEvent);
  }
}
