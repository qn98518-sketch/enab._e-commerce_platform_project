import { usesLocalV2 } from "./connection";
import { requireRuntime } from "./permissions";
import { Pool, PoolClient } from "pg";
import { z } from "zod";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";

// Supplied by the API's verified identity provider, never by a request body.
export type VerifiedIdentity = {
  issuer: string;
  subject: string;
  expiresAt: Date;
};

export async function withActor<T>(
  pool: Pool,
  identity: VerifiedIdentity,
  operation: (client: PoolClient, actor: string) => Promise<T>,
): Promise<T> {
  if (
    !identity.issuer ||
    !identity.subject ||
    !(identity.expiresAt.getTime() > Date.now())
  )
    throw new UnauthorizedException();
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
    await client.query("SET LOCAL statement_timeout = '5s'");
    await client.query("SET LOCAL lock_timeout = '3s'");
    const v2 = usesLocalV2(pool);
    await requireRuntime(client, v2 ? "2.0" : "2.1");
    const result = await client.query<{ id: string }>(
      v2
        ? "SELECT id FROM enab_access.actor($1,$2,$3)"
        : `
      SELECT a.id FROM enab.account_identity i
      JOIN enab.account a ON a.id=i.account_id
      WHERE i.issuer=$1 AND i.subject=$2 AND i.disabled_at IS NULL
      AND a.status='active' AND a.closed_at IS NULL AND clock_timestamp()<$3
      FOR SHARE OF a,i`,
      [identity.issuer, identity.subject, identity.expiresAt],
    );
    if (result.rows.length !== 1) throw new ForbiddenException();
    const id = z.uuid().parse(result.rows[0]?.id);
    await client.query("SELECT set_config('enab.actor_id', $1::text, true)", [
      id,
    ]);
    const data = await operation(client, id);
    if (!(identity.expiresAt.getTime() > Date.now()))
      throw new UnauthorizedException();
    await client.query("COMMIT");
    return data;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    client.release(discard);
  }
}
