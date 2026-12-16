import { ConflictException, ForbiddenException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { z } from "zod";
import {
  withActor,
  type VerifiedIdentity,
} from "../database/phase1/transaction";

const edit = z.strictObject({
  listingId: z.uuid(),
  revision: z.int().min(0).max(2147483646),
  title: z.string().trim().max(200),
  description: z.string().trim().max(10000),
  origin: z.string().trim().max(500),
  attributes: z
    .record(z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), z.string().max(500))
    .refine((fields) => Object.keys(fields).length <= 64),
});

// Editing copy never grants submission, evidence access or live SKU changes.
export function editListing(
  pool: Pool,
  identity: VerifiedIdentity,
  input: unknown,
) {
  const draft = edit.parse(input);
  return withActor(pool, identity, async (db, actor) => {
    const result = await db.query(
      `
      UPDATE enab.listing l
      SET title=$4, description=$5, origin=$6,
          attributes=jsonb_set(l.attributes,'{category}', $7::jsonb,true),
          revision=l.revision+1, updated_by=$1, updated_at=clock_timestamp()
      FROM enab.product p
      WHERE l.id=$2 AND l.product_id=p.id AND l.status='draft' AND l.revision=$3
        AND (enab.has_permission($1,'catalog.edit',p.shop_id)
          OR enab.can_assist_draft($1,l.id,true))
      RETURNING l.id,l.revision,p.shop_id`,
      [
        actor,
        draft.listingId,
        draft.revision,
        draft.title,
        draft.description,
        draft.origin,
        JSON.stringify(draft.attributes),
      ],
    );
    if (!result.rowCount) {
      const visible = await db.query(
        `SELECT 1 FROM enab.listing l
        JOIN enab.product p ON p.id=l.product_id WHERE l.id=$2 AND l.status='draft'
        AND (enab.has_permission($1,'catalog.edit',p.shop_id) OR enab.can_assist_draft($1,l.id,true))`,
        [actor, draft.listingId],
      );
      if (!visible.rowCount) throw new ForbiddenException();
      throw new ConflictException("Reload the current listing revision");
    }
    const row = result.rows[0];
    await db.query(
      `INSERT INTO enab.audit_event
      (actor_id,entity_id,correlation_id,shop_id,action,entity_type,result,created_at)
      VALUES ($1,$2,$3,$4,'catalog.edit','listing','success',clock_timestamp())`,
      [actor, row.id, randomUUID(), row.shop_id],
    );
    return { id: row.id, revision: row.revision };
  });
}
