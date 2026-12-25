import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { settings } from "../config";
import { Database } from "../database/database";
import { sessions, audits } from "../database/schema";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
export interface Actor {
  userId: string;
  digest: string;
}
interface AuthWindow {
  expiresAt: number;
  failed: number;
  limitLogged: boolean;
}

@Injectable()
export class SessionService {
  private readonly config = settings();
  private readonly logger = new Logger(SessionService.name);
  private readonly attempts = new Map<string, AuthWindow>();
  private readonly events = new EventEmitter();

  constructor(@Inject(Database) private readonly database: Database) {}

  async authenticateFromSource(
    header: string | undefined,
    address: string | undefined,
    requestId: string,
  ): Promise<Actor> {
    // Read the socket address rather than accepting proxy headers from clients.
    const source = address?.replace(/^::ffff:/, "") ?? "unknown";
    const now = Date.now();
    let window = this.attempts.get(source);
    if (!window || window.expiresAt <= now) {
      if (this.attempts.size >= 4096) {
        for (const [key, entry] of this.attempts)
          if (entry.expiresAt <= now) this.attempts.delete(key);
        if (this.attempts.size >= 4096)
          throw new HttpException(
            "Too many requests",
            HttpStatus.TOO_MANY_REQUESTS,
          );
      }
      window = {
        expiresAt: now + this.config.AUTH_FAILURE_WINDOW_MS,
        failed: 0,
        limitLogged: false,
      };
      this.attempts.set(source, window);
    }
    if (window.failed >= this.config.AUTH_FAILURE_LIMIT) {
      if (!window.limitLogged) {
        this.logger.warn({ event: "session.auth_limited", requestId });
        window.limitLogged = true;
      }
      throw new HttpException(
        "Too many requests",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    try {
      return await this.authenticate(header);
    } catch (error) {
      if (error instanceof UnauthorizedException) window.failed++;
      throw error;
    }
  }

  onRevocation(listener: (digest: string) => void): () => void {
    this.events.on("revoked", listener);
    return () => this.events.off("revoked", listener);
  }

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
    // Notify local socket connections after the revocation is committed.
    this.events.emit("revoked", actor.digest);
  }
}
