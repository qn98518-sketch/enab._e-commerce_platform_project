import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from "@nestjs/common";
import { and, eq, desc, asc } from "drizzle-orm";
import { z } from "zod";
import { Database } from "../database/database";
import { PolicyService } from "../authorization/policy.service";
import {
  preferences,
  tickets,
  replies,
  users,
  memberships,
} from "../database/schema";
import { Context, record, Tx } from "./audit";
import { ticket, reply, response, Page } from "./contracts";
type Ticket = typeof tickets.$inferSelect;
type Reply = typeof replies.$inferSelect;
@Injectable()
export class SupportService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(PolicyService) private readonly policy: PolicyService,
  ) {}
  async preference(userId: string): Promise<{ simple: boolean }> {
    const [row] = await this.database.db
      .select()
      .from(preferences)
      .where(eq(preferences.userId, userId));
    return { simple: row?.simple ?? false };
  }
  async savePreference(
    userId: string,
    simple: boolean,
  ): Promise<{ simple: boolean }> {
    await this.database.db
      .insert(preferences)
      .values({ userId, simple })
      .onConflictDoUpdate({ target: preferences.userId, set: { simple } });
    return { simple };
  }
  async create(ctx: Context, input: z.infer<typeof ticket>): Promise<Ticket> {
    return this.database.db.transaction(async (tx) => {
      await this.policy.requireMembership(
        ctx.actor.userId,
        input.storeId,
        ["owner"],
        tx,
      );
      const [created] = await tx
        .insert(tickets)
        .values({ ...input, requesterId: ctx.actor.userId })
        .onConflictDoNothing()
        .returning();
      if (!created) throw new ConflictException();
      await record(tx, ctx, "ticket", input.id, "ticket.created", {
        status: created.status,
      });
      return created;
    });
  }
  private async requireAgent(tx: Tx, userId: string): Promise<void> {
    const [user] = await tx
      .select({ support: users.supportAgent })
      .from(users)
      .where(eq(users.id, userId));
    if (!user?.support) throw new ForbiddenException();
  }
  async list(ctx: Context, page: Page): Promise<Ticket[]> {
    const rows = await this.database.db
      .select({ ticket: tickets })
      .from(tickets)
      .innerJoin(
        memberships,
        and(
          eq(memberships.userId, tickets.requesterId),
          eq(memberships.storeId, tickets.storeId),
          eq(memberships.role, "owner"),
        ),
      )
      .where(eq(tickets.requesterId, ctx.actor.userId))
      .orderBy(desc(tickets.updatedAt), tickets.id)
      .limit(page.limit)
      .offset(page.offset);
    return rows.map((row) => row.ticket);
  }
  private async access(
    tx: Tx,
    ctx: Context,
    id: string,
    agent: boolean,
  ): Promise<Ticket> {
    const [row] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.id, id))
      .for("update");
    if (!row) throw new ForbiddenException();
    if (agent) {
      if (ctx.actor.userId === row.requesterId) throw new ForbiddenException();
      await this.requireAgent(tx, ctx.actor.userId);
    } else {
      if (row.requesterId !== ctx.actor.userId) throw new ForbiddenException();
      await this.policy.requireMembership(
        ctx.actor.userId,
        row.storeId,
        ["owner"],
        tx,
      );
    }
    return row;
  }
  async thread(
    ctx: Context,
    id: string,
    page: Page,
    agent = false,
  ): Promise<Ticket & { messages: Reply[] }> {
    return this.database.db.transaction(async (tx) => {
      const row = await this.access(tx, ctx, id, agent);
      if (agent) await record(tx, ctx, "ticket", id, "ticket.viewed");
      const messages = await tx
        .select()
        .from(replies)
        .where(eq(replies.ticketId, id))
        .orderBy(asc(replies.createdAt), replies.id)
        .limit(page.limit)
        .offset(page.offset);
      return { ...row, messages };
    });
  }
  async append(
    ctx: Context,
    id: string,
    body: z.infer<typeof reply> | z.infer<typeof response>,
  ): Promise<Reply> {
    return this.database.db.transaction(async (tx) => {
      const row = await this.access(tx, ctx, id, "status" in body);
      if (row.status === "closed") throw new ConflictException();
      const status = "status" in body ? body.status : "open";
      const [created] = await tx
        .insert(replies)
        .values({
          ticketId: id,
          authorId: ctx.actor.userId,
          id: body.id,
          message: body.message,
          status,
        })
        .onConflictDoNothing()
        .returning();
      if (!created) throw new ConflictException();
      await tx
        .update(tickets)
        .set({ status, updatedAt: new Date() })
        .where(eq(tickets.id, id));
      await record(
        tx,
        ctx,
        "ticket",
        id,
        "ticket.message",
        { status, messageId: body.id },
        { status: row.status },
      );
      return created;
    });
  }
}
