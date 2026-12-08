import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { PoolClient } from 'pg';
import pool from '../config/database';
import { DemoContext, DemoError, scopeLock, transaction, requestSchema } from './lightspace';

const digest = (token: string) => createHash('sha256').update(token).digest('hex');
export type HostedSession = DemoContext & { expiresAt: string };
const context = (row: any): HostedSession => ({ scopeId: row.id, orgId: row.org_id, customerId: row.customer_id, productId: row.product_id, expiresAt: new Date(row.expires_at).toISOString() });
export async function resolveSession(token?: string): Promise<HostedSession | null> {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const row = (await pool.query('SELECT * FROM lightspace_demo.sessions WHERE token_hash=$1 AND expires_at>NOW()', [digest(token)])).rows[0];
  return row ? context(row) : null;
}
export async function capacity(client: PoolClient) {
  const size = Number((await client.query('SELECT pg_database_size(current_database()) AS bytes')).rows[0].bytes);
  if (size > 512 * 1024 * 1024) throw new DemoError(503, 'Demo storage is full. Existing records remain available. Please try later.');
}
export async function createSession(ipHash: string) {
  return transaction(async client => {
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('lightspace-session-capacity', 2))");
    await capacity(client);
    const count = Number((await client.query('SELECT count(*) FROM lightspace_demo.sessions')).rows[0].count);
    if (count >= 250) throw new DemoError(503, 'The demo is at capacity. Please try again later.');
    const rate = (await client.query(`INSERT INTO lightspace_demo.session_rates(ip_hash,window_at,attempts) VALUES($1,NOW(),1)
      ON CONFLICT(ip_hash) DO UPDATE SET attempts=CASE WHEN lightspace_demo.session_rates.window_at<NOW()-interval '1 hour' THEN 1 ELSE lightspace_demo.session_rates.attempts+1 END,
      window_at=CASE WHEN lightspace_demo.session_rates.window_at<NOW()-interval '1 hour' THEN NOW() ELSE lightspace_demo.session_rates.window_at END RETURNING attempts`, [ipHash])).rows[0];
    if (rate.attempts > 10) throw new DemoError(429, 'Too many demo starts from this connection. Please try again in an hour.');
    const scopeId=randomUUID(), orgId=randomUUID(), customerId=randomUUID(), productId=randomUUID(), token=randomBytes(32).toString('hex');
    await client.query("INSERT INTO organizations(id,name,status,default_currency,locale,timezone) VALUES($1,'Fictional Terra Water Studio','active','USD','en-US','UTC')", [orgId]);
    await client.query(`INSERT INTO products(id,org_id,name,sku,status,base_price,cost_price,currency)
      VALUES($1,$2,'Water resilience blueprint: one planning package','DEMO-WATER-PLAN','active',2400,900,'USD')`, [productId,orgId]);
    const row=(await client.query(`INSERT INTO lightspace_demo.sessions(id,token_hash,org_id,customer_id,product_id,expires_at,ip_hash)
      VALUES($1,$2,$3,$4,$5,NOW()+interval '7 days',$6) RETURNING *`, [scopeId,digest(token),orgId,customerId,productId,ipHash])).rows[0];
    return { session: context(row), token };
  });
}
export async function resetSession(session: HostedSession) {
  await transaction(async client => {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 1))',[session.scopeId]);
    await client.query('DELETE FROM organizations WHERE id=$1 AND EXISTS(SELECT 1 FROM lightspace_demo.sessions WHERE id=$2 AND org_id=$1)',[session.orgId,session.scopeId]);
  });
}
export async function expireSessions() {
  const rows=(await pool.query('SELECT id,org_id FROM lightspace_demo.sessions WHERE expires_at<=NOW() LIMIT 250')).rows;
  for (const row of rows) await transaction(async client => {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 1))',[row.id]);
    await client.query('DELETE FROM organizations WHERE id=$1 AND EXISTS(SELECT 1 FROM lightspace_demo.sessions WHERE id=$2 AND expires_at<=NOW())',[row.org_id,row.id]);
  });
  await pool.query("DELETE FROM lightspace_demo.session_rates WHERE window_at<NOW()-interval '1 day'");
}
const orderSchema=z.object({id:requestSchema.shape.id,propertyId:requestSchema.shape.propertyId,serviceId:z.literal('land-review'),kind:z.literal('order'),brief:z.string().trim().min(15).max(2000)}).strict();
export async function listOrders(session: DemoContext) {
  return (await pool.query('SELECT state FROM lightspace_demo.orders WHERE scope_id=$1 ORDER BY state->>\'createdAt\' DESC',[session.scopeId])).rows.map(row=>row.state);
}
export async function getOrder(session: DemoContext,id: string) {
  const row=(await pool.query('SELECT state FROM lightspace_demo.orders WHERE scope_id=$1 AND id=$2',[session.scopeId,id])).rows[0];
  if (!row) throw new DemoError(404,'Demo source request not found');
  return row.state;
}
export async function createOrder(session: DemoContext,value: unknown) {
  const input=orderSchema.parse(value);
  return transaction(async client=>{
    await scopeLock(client,session);
    const old=(await client.query('SELECT state FROM lightspace_demo.orders WHERE scope_id=$1 AND id=$2',[session.scopeId,input.id])).rows[0]?.state;
    if(old){
      if(old.propertyId!==input.propertyId || old.brief!==input.brief) throw new DemoError(409,'This source brief is already saved with a different scope.');
      return old;
    }
    await capacity(client);
    const count=Number((await client.query('SELECT count(*) FROM lightspace_demo.orders WHERE scope_id=$1',[session.scopeId])).rows[0].count);
    if(count>=5) throw new DemoError(429,'This demo allows five source requests. Reset your demo to start again.');
    const state={...input,createdAt:new Date().toISOString()};
    await client.query('INSERT INTO lightspace_demo.orders(scope_id,id,state) VALUES($1,$2,$3)',[session.scopeId,input.id,JSON.stringify(state)]);
    return state;
  });
}
export async function advanceOrder(session: DemoContext,id: string,value: unknown,stage:'deliveredAt'|'tasksAddedAt') {
  z.object({confirm:z.literal(true)}).strict().parse(value);
  return transaction(async client=>{
    await scopeLock(client,session);
    const state=(await client.query('SELECT state FROM lightspace_demo.orders WHERE scope_id=$1 AND id=$2 FOR UPDATE',[session.scopeId,id])).rows[0]?.state;
    if(!state) throw new DemoError(404,'Demo source request not found');
    if(stage==='tasksAddedAt'&&!state.deliveredAt) throw new DemoError(409,'Review the sample delivery first');
    if(state[stage])return state;
    state[stage]=new Date().toISOString();
    await client.query('UPDATE lightspace_demo.orders SET state=$3 WHERE scope_id=$1 AND id=$2',[session.scopeId,id,JSON.stringify(state)]);
    return state;
  });
}
