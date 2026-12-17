import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createPool } from '../src/database';
async function main() {
  const pool=createPool(true), client=await pool.connect();
  try {
    await client.query('BEGIN');
    const issuer='https://auth-test.invalid/auth/v1', subject=randomUUID(), email=`${subject}@example.test`;
    const first=await client.query('SELECT * FROM enab.bind_auth_account($1,$2,$3,$4)',[issuer,subject,email,'Auth test']);
    const again=await client.query('SELECT * FROM enab.bind_auth_account($1,$2,$3,$4)',[issuer,subject,email,'Changed metadata']);
    assert.equal(first.rows[0].id,again.rows[0].id);
    assert.equal(again.rows[0].display_name,'Auth test');
    const roles=await client.query('SELECT count(*)::int AS n FROM enab.account_roles WHERE user_id=$1',[first.rows[0].id]);
    assert.equal(roles.rows[0].n,0);
    await client.query('SAVEPOINT collision');
    await assert.rejects(client.query('SELECT * FROM enab.bind_auth_account($1,$2,$3,$4)',[issuer,randomUUID(),email,'Other identity']));
    await client.query('ROLLBACK TO SAVEPOINT collision');
    await client.query("UPDATE enab.account SET status='locked' WHERE id=$1",[first.rows[0].id]);
    const locked=await client.query('SELECT * FROM enab.bind_auth_account($1,$2,$3,$4)',[issuer,subject,email,'Auth test']);
    assert.equal(locked.rowCount,0);
    console.log('Passed identity idempotency, email collision, no automatic roles, locked account rejection. Fixtures rolled back.');
  } finally {await client.query('ROLLBACK');client.release();await pool.end();}
}
main().catch(()=>{console.error('Auth database verification failed');process.exit(1);});
