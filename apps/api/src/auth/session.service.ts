import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { Database } from "../database/database";
import { sessions, audits } from "../database/schema";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
export interface Actor {
  userId: string;
  digest: string;
}

@Injectable()
export class SessionService {
  constructor(@Inject(Database) private readonly database: Database) {}
  async authenticate(header?: string): Promise<Actor> {
    const token = /^Bearer ([a-f0-9]{64})$/i.exec(header ?? "")?.[1];
    if (!token) throw new UnauthorizedException();
    const digest = hashToken(token);
    const [session] = await this.database.db
      .select({ userId: sessions.userId })
      .from(sessions)
      .where(
        and(
          eq(sessions.digest, digest),
          process.env.ENAB_DATABASE === "shared"
            ? sql`exists(select 1 from enab.account a where a.id=${sessions.userId} and a.status='active')`
            : undefined,
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, sql`now()`),
        ),
      );
    if (!session) throw new UnauthorizedException();
    return { ...session, digest };
  }
  async revoke(actor: Actor, requestId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const changed = await tx
        .update(sessions)
        .set({ revokedAt: sql`now()` })
        .where(
          and(
            eq(sessions.digest, actor.digest),
            eq(sessions.userId, actor.userId),
            isNull(sessions.revokedAt),
          ),
        )
        .returning({ id: sessions.userId });
      if (changed.length)
        await tx.insert(audits).values({
          actorId: actor.userId,
          action: "session.revoked",
          requestId,
        });
    });
  }
}
