import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifiedSessionId, requireSessionDeadline } from '../src/session-policy';
const user='00000000-0000-4000-8000-000000000001';
const session='00000000-0000-4000-8000-000000000002';
const token=(payload: object)=>`header.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.signature`;
test('session ID must belong to the already verified user',()=>{
  assert.equal(verifiedSessionId(token({sub:user,session_id:session}),user),session);
  assert.throws(()=>verifiedSessionId(token({sub:'other',session_id:session}),user));
  assert.throws(()=>verifiedSessionId(token({sub:user,session_id:'bad'}),user));
  assert.throws(()=>verifiedSessionId('broken',user));
});
test('fixed seven-day deadline rejects exactly at expiry and ignores token refresh time',()=>{
  const created=Date.parse('2026-01-01T00:00:00Z');
  const deadline=new Date(created+7*24*60*60*1000);
  assert.equal(requireSessionDeadline(deadline,deadline.getTime()-1),deadline.toISOString());
  assert.throws(()=>requireSessionDeadline(deadline,deadline.getTime()));
  assert.throws(()=>requireSessionDeadline(deadline,deadline.getTime()+1));
  assert.throws(()=>requireSessionDeadline(null,created));
  assert.throws(()=>requireSessionDeadline('bad',created));
});
