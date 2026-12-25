import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { Database } from "../database/database";
import { one } from "../common/commerce";
import { sealPrivate } from "../security/seal";
import { Context, Tx, record } from "../seller/audit";
import { sanitizeImage, uploadBytes } from "./image";

@Injectable()
export class UploadsService {
  private active = 0;
  constructor(@Inject(Database) private readonly database: Database) {}

  private async ownerDraft(tx: Tx, userId: string, draftId: string) {
    return one(
      tx,
      sql`
      SELECT d.id FROM seller_drafts AS d
      JOIN memberships AS m ON m.store_id = d.store_id
      WHERE d.id = ${draftId} AND d.completed_at IS NULL
        AND m.user_id = ${userId} AND m.role = 'owner'
      FOR UPDATE OF d
    `,
    );
  }

  async authorize(ctx: Context, id: string) {
    await this.database.db.transaction(async (tx) => {
      await this.ownerDraft(tx, ctx.actor.userId, id);
    });
  }

  async quarantine(ctx: Context, draftId: string, bytes: Buffer, mime: string) {
    if (this.active >= 2) throw new ServiceUnavailableException();
    this.active++;
    try {
      const image = await sanitizeImage(bytes, mime);
      if (image.length > uploadBytes) throw new PayloadTooLargeException();
      return await this.database.db.transaction(async (tx) => {
        const session = await tx.execute(sql`
          SELECT 1 FROM local_sessions
          WHERE digest = ${ctx.actor.digest} AND user_id = ${ctx.actor.userId}
            AND revoked_at IS NULL AND expires_at > clock_timestamp()
          FOR SHARE
        `);
        if (session.rows.length !== 1) throw new ForbiddenException();
        await this.ownerDraft(tx, ctx.actor.userId, draftId);
        const count = await one<{ count: number }>(
          tx,
          sql`
          SELECT count(*)::integer AS count FROM draft_image_uploads
          WHERE draft_id = ${draftId}
        `,
        );
        if (count.count >= 5) throw new ConflictException();

        const id = randomUUID();
        const sealed = sealPrivate(image, "draft-image:" + draftId + ":" + id);
        const inserted = await tx.execute(sql`
          INSERT INTO draft_image_uploads(id, draft_id, actor_id, ciphertext)
          SELECT ${id}, d.id, m.user_id, ${sealed} FROM seller_drafts AS d
          JOIN memberships AS m ON m.store_id = d.store_id
          WHERE d.id = ${draftId} AND d.completed_at IS NULL
            AND m.user_id = ${ctx.actor.userId} AND m.role = 'owner'
        `);
        if (inserted.rowCount !== 1) throw new ForbiddenException();
        await record(tx, ctx, "draft", draftId, "draft.image_quarantined", {
          imageId: id,
        });
        return { id, status: "quarantined" as const };
      });
    } finally {
      this.active--;
    }
  }
}
