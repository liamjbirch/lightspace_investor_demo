import express from 'express';
import path from 'node:path';
import { randomBytes, randomUUID, createHash, createHmac } from 'node:crypto';
import { z } from 'zod';
import pool from '../config/database';
import { DemoError } from './lightspace';

export const assumptions = z.object({
  quotesPerWeek: z.number().int().min(0).max(500), minutesPerQuote: z.number().min(1).max(120),
  minutesSaved: z.number().min(0).max(120), hourlyCost: z.number().min(0).max(250),
  monthlyPrice: z.number().min(0).max(1000), businessUse: z.boolean()
}).strict().refine(v => v.minutesSaved <= v.minutesPerQuote, 'Minutes saved cannot exceed current time');
export function calculate(v: z.infer<typeof assumptions>) {
  const hours = v.quotesPerWeek * 52 / 12 * v.minutesSaved / 60;
  const value = hours * v.hourlyCost;
  return { hoursPerMonth: +hours.toFixed(2), timeValueUsd: +value.toFixed(2), netValueUsd: +(value-v.monthlyPrice).toFixed(2),
    breakEvenQuotesPerWeek: v.minutesSaved > 0 && v.hourlyCost > 0 ? Math.ceil(v.monthlyPrice/(v.minutesSaved/60*v.hourlyCost*52/12)) : null };
}
export function attribution(input: any) {
  const pick=(v:any,allowed:string[])=>allowed.includes(v)?v:'unknown';
  return { source:pick(input.source,['lightspace','dealer-guide','rainflo','direct']),
    medium:pick(input.medium,['marketplace','guide','email','direct']), campaign:pick(input.campaign,['dealer-workflow','dealer-validation','original-demo']) };
}
const digest=(v:string)=>createHash('sha256').update(v).digest('hex');
export async function mountDocuScoutGrowth(app: express.Express, options:{local:boolean;salt:string;requestIP:(req:express.Request)=>string}) {
  const root=path.resolve(process.env.DOCUSCOUT_GROWTH_ROOT || '/app/growth/public');
  const cookie=options.local?'docuscout_growth_local':'__Host-docuscout_growth';
  const cookieOptions={httpOnly:true,secure:!options.local,sameSite:'lax' as const,path:'/',maxAge:30*86400000};
  const cleanup=()=>pool.query('DELETE FROM docuscout_growth.visits WHERE expires_at < now()');
  await cleanup(); const timer=setInterval(()=>cleanup().catch(()=>console.error('Growth expiry unavailable')),3600000);timer.unref();
  const wrap=(fn:(req:express.Request,res:express.Response)=>Promise<any>)=>(req:express.Request,res:express.Response,next:express.NextFunction)=>{fn(req,res).catch(next);};
  async function current(req:express.Request) {
    const token=req.cookies[cookie];
    if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return null;
    return (await pool.query('SELECT * FROM docuscout_growth.visits WHERE token_hash=$1 AND expires_at>now()',[digest(token)])).rows[0]||null;
  }
  async function requireVisit(req:express.Request) {const v=await current(req);if(!v)throw new DemoError(401,'Please reload the page to start a fresh visit.');return v;}
  app.post('/api/docuscout-growth/session',wrap(async(req,res)=>{
    const body=z.object({audience:z.enum(['unknown','operator','fixture']),source:z.string().max(40),medium:z.string().max(40),campaign:z.string().max(60)}).strict().parse(req.body);
    let v=await current(req);
    const audience=/bot|crawl|spider|HeadlessChrome/i.test(req.get('user-agent')||'')&&body.audience==='unknown'?'operator':body.audience;
    if(v){
      // Test exclusion is sticky even when an operator starts from a previously unmarked visit.
      if(['operator','fixture'].includes(audience)&&!['operator','fixture'].includes(v.population))v=(await pool.query('UPDATE docuscout_growth.visits SET population=$2 WHERE id=$1 RETURNING *',[v.id,audience])).rows[0];
    }else{
      const ip=createHmac('sha256',options.salt).update(options.requestIP(req)+new Date().toISOString().slice(0,10)).digest('hex');
      const client=await pool.connect();
      try {await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(718181)');
        const limits=(await client.query("SELECT count(*)::int AS total,count(*) FILTER(WHERE ip_hash=$1 AND created_at>now()-interval '1 hour')::int AS recent FROM docuscout_growth.visits",[ip])).rows[0];
        if(limits.total>=5000||limits.recent>=30)throw new DemoError(429,'Too many visits from this connection. Please try later.');
        const a=attribution(body),token=randomBytes(32).toString('hex');
        v=(await client.query("INSERT INTO docuscout_growth.visits(id,token_hash,ip_hash,expires_at,population,source,medium,campaign) VALUES($1,$2,$3,now()+interval '30 days',$4,$5,$6,$7) RETURNING *",[randomUUID(),digest(token),ip,audience,a.source,a.medium,a.campaign])).rows[0];
        await client.query('COMMIT');res.cookie(cookie,token,cookieOptions);
      }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
    }
    const interest=(await pool.query('SELECT id FROM docuscout_growth.interests WHERE visit_id=$1',[v.id])).rows[0];
    res.json({ready:true,population:v.population,interestId:interest?.id||null});
  }));
  app.post('/api/docuscout-growth/evaluate',wrap(async(req,res)=>{
    const v=await requireVisit(req),input=assumptions.parse(req.body),qualifies=input.businessUse&&input.quotesPerWeek>=10;
    await pool.query(`UPDATE docuscout_growth.visits SET inputs=$2,evaluated_at=now(),
      population=CASE WHEN population='unknown' AND $3 THEN 'customer' ELSE population END,
      qualified_at=CASE WHEN $3 AND population IN ('unknown','customer') THEN COALESCE(qualified_at,now()) ELSE NULL END,
      activated_at=CASE WHEN $3 AND population IN ('unknown','customer') AND sample_at IS NOT NULL AND history_at IS NOT NULL THEN COALESCE(activated_at,now()) ELSE NULL END WHERE id=$1`,[v.id,JSON.stringify(input),qualifies]);
    res.json({result:calculate(input),qualifiedWorkflow:qualifies});
  }));
  app.post('/api/docuscout-growth/proof',wrap(async(req,res)=>{
    const v=await requireVisit(req),{step}=z.object({step:z.enum(['sample','history'])}).strict().parse(req.body);
    const field=step==='sample'?'sample_at':'history_at';
    await pool.query(`UPDATE docuscout_growth.visits SET ${field}=COALESCE(${field},now()) WHERE id=$1`,[v.id]);
    await pool.query("UPDATE docuscout_growth.visits SET activated_at=COALESCE(activated_at,now()) WHERE id=$1 AND population='customer' AND qualified_at IS NOT NULL AND sample_at IS NOT NULL AND history_at IS NOT NULL",[v.id]);
    res.json({recorded:true});
  }));
  app.post('/api/docuscout-growth/interest',wrap(async(req,res)=>{
    const v=await requireVisit(req);
    const b=z.object({business:z.string().trim().min(2).max(120).regex(/^[^<>\r\n]+$/),email:z.string().trim().email().max(254),bottleneck:z.enum(['catalog-prices','revisions','approval','customer-copy','other']),consent:z.literal(true),website:z.literal('')}).strict().parse(req.body);
    if(!v.evaluated_at||!v.sample_at||!v.history_at)throw new DemoError(409,'Calculate your workflow and inspect both sample steps first.');
    const client=await pool.connect();
    try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(718182)');
      if(b.email.toLowerCase().endsWith('.invalid'))await client.query("UPDATE docuscout_growth.visits SET population='fixture' WHERE id=$1",[v.id]);
      const existing=(await client.query('SELECT id FROM docuscout_growth.interests WHERE visit_id=$1',[v.id])).rows[0];
      if(existing){await client.query('COMMIT');return res.json({received:true,id:existing.id,status:'unverified_interest'});}
      const count=Number((await client.query('SELECT count(*) FROM docuscout_growth.interests')).rows[0].count);
      if(count>=1000)throw new DemoError(503,'Interest registration is at capacity. Please email contact@mbridgeadvisory.com.');
      const id=randomUUID();await client.query('INSERT INTO docuscout_growth.interests(id,visit_id,business,email,bottleneck,consent_version,qualified) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,v.id,b.business,b.email.toLowerCase(),b.bottleneck,'dealer-interest-v1',Boolean(v.activated_at&&v.qualified_at)]);
      await client.query('COMMIT');res.status(201).json({received:true,id,status:'unverified_interest'});
    }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
  }));
  app.delete('/api/docuscout-growth/interest',wrap(async(req,res)=>{
    const v=await requireVisit(req);z.object({confirm:z.literal(true)}).strict().parse(req.body);
    const deleted=await pool.query('DELETE FROM docuscout_growth.interests WHERE visit_id=$1',[v.id]);res.json({withdrawn:Boolean(deleted.rowCount)});
  }));
  app.get(/^\/docuscout$/,(req,res)=>res.redirect(302,'/docuscout/'+(req.url.includes('?')?'?'+req.url.split('?')[1]:'')));
  app.use('/docuscout',express.static(root,{index:'index.html',maxAge:0,fallthrough:false}));
}
