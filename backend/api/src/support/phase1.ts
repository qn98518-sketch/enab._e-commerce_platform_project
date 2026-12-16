import { usesLocalV2 } from "../database/phase1/connection";
import { ConflictException, ForbiddenException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import {
  withActor,
  type VerifiedIdentity,
} from "../database/phase1/transaction";

async function requireParticipant(
  pool: Pool,
  db: PoolClient,
  actor: string,
  conversation: string,
) {
  const access = await db.query(
    usesLocalV2(pool)
      ? "SELECT id FROM enab_access.participant($1,$2)"
      : `SELECT id FROM enab.conversation
    WHERE id=$1 AND (buyer_id=$2 OR enab.has_permission($2,'inbox.reply',shop_id))
    FOR SHARE`,
    [conversation, actor],
  );
  if (!access.rowCount) throw new ForbiddenException();
}

export function recentMessages(
  pool: Pool,
  identity: VerifiedIdentity,
  id: string,
) {
  const conversation = z.uuid().parse(id);
  return withActor(pool, identity, async (db, actor) => {
    await requireParticipant(pool, db, actor, conversation);
    return (
      await db.query(
        `SELECT id,body,sent_at,sender_id=$2 AS mine
      FROM enab.message WHERE conversation_id=$1 ORDER BY sent_at DESC,id DESC LIMIT 50`,
        [conversation, actor],
      )
    ).rows.reverse();
  });
}

const message = z.strictObject({
  conversation: z.uuid(),
  clientKey: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(4000),
});

export function sendMessage(
  pool: Pool,
  identity: VerifiedIdentity,
  input: unknown,
) {
  const { conversation, clientKey, body } = message.parse(input);
  return withActor(pool, identity, async (db, actor) => {
    await requireParticipant(pool, db, actor, conversation);
    const values = [conversation, actor, clientKey, body];
    const inserted = await db.query(
      `INSERT INTO enab.message
      (conversation_id,sender_id,client_key,body,sent_at)
      VALUES ($1,$2,$3,$4,clock_timestamp()) ON CONFLICT DO NOTHING RETURNING id`,
      values,
    );
    if (inserted.rowCount) return inserted.rows[0].id as string;
    const retry = await db.query(
      `SELECT id FROM enab.message
      WHERE conversation_id=$1 AND sender_id=$2 AND client_key=$3 AND body=$4`,
      values,
    );
    if (retry.rowCount !== 1)
      throw new ConflictException("Message key already used");
    return retry.rows[0].id as string;
  });
}
