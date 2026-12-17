import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import { Pool } from 'pg';

async function main() {
  const env = parse(readFileSync(resolve(__dirname,'../.env.local-postgres')));
  const url = new URL(env.DATABASE_ADMIN_URL);
  assert.equal(url.hostname,'127.0.0.1');
  assert.equal(url.port,'55432');
  assert.equal(url.pathname,'/enab_local');
  const pool = new Pool({connectionString:url.toString(),connectionTimeoutMillis:4000,max:1});
  const client = await pool.connect();
  const user='00000000-0000-4000-8000-000000000001';
  const session='00000000-0000-4000-8000-000000000002';
  try {
    assert.equal((await client.query("SELECT to_regnamespace('auth') IS NULL AS empty")).rows[0].empty,true);
    await client.query('BEGIN');
    await client.query('CREATE SCHEMA auth; CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid,created_at timestamptz,not_after timestamptz)');
    const sql=readFileSync(resolve(__dirname,'../../../enab_GD1_v2.1/auth_session_lifetime.sql'),'utf8')
      .replace(/^(BEGIN;|COMMIT;|REVOKE .*|GRANT .*)$/gm,'');
    await client.query(sql);
    await client.query("INSERT INTO auth.sessions VALUES($1,$2,statement_timestamp()-interval '167 hours',NULL)",[session,user]);
    const deadline=async(u=user)=>(await client.query('SELECT enab.auth_session_deadline($1,$2) AS value',[u,session])).rows[0].value;
    assert.ok(await deadline());
    assert.equal(await deadline(session),null);
    await client.query("UPDATE auth.sessions SET created_at=statement_timestamp()-interval '168 hours'");
    assert.equal(await deadline(),null);
    await client.query("UPDATE auth.sessions SET created_at=statement_timestamp()-interval '169 hours'");
    assert.equal(await deadline(),null);
    await client.query("UPDATE auth.sessions SET created_at=statement_timestamp(),not_after=statement_timestamp()-interval '1 second'");
    assert.equal(await deadline(),null);
    await client.query('DELETE FROM auth.sessions');
    assert.equal(await deadline(),null);
    console.log('Passed SQL session lifetime: valid, wrong user, seven-day boundary, expired, earlier not_after, revoked. Local fixtures rolled back.');
  } finally { await client.query('ROLLBACK');client.release();await pool.end(); }
}
main().catch((e: unknown)=>{console.error('Local session SQL verification failed',e instanceof Error ? e.message : 'Unknown error');process.exit(1);});
