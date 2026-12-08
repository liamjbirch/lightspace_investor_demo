/** Public fictional demo entry. No original auth, billing, AI, upload or provider API is mounted. */
import express from 'express';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { z, ZodError } from 'zod';
import pool from '../config/database';
import { DemoError, DemoRequest, prepareRequest, issueQuote, acceptQuote, deliverWork, reviewWork, getRequest, listRequests, forBuyer, identitySchema } from './lightspace';
import { HostedSession, resolveSession, createSession, resetSession, expireSessions, createOrder, getOrder, listOrders, advanceOrder } from './lightspaceHostedData';
import { mountDocuScoutGrowth } from './docuscoutGrowth';

async function main() {
  if(process.env.DOCUSCOUT_LIGHTSPACE_DEMO!=='hosted-fictional-only'||process.env.DOCUSCOUT_DATABASE_MODE!=='demo-loopback') throw new Error('Dedicated hosted demo configuration required');
  if(Object.keys(process.env).some(key=>/^(STRIPE_|ANTHROPIC_|OPENAI_API_KEY|AWS_ACCESS_KEY|RESEND_)/.test(key))) throw new Error('Provider credentials are forbidden in the demo runtime');
  const origin=new URL(process.env.DEMO_ORIGIN || 'invalid:');
  const local=origin.protocol==='http:'&&origin.hostname==='127.0.0.1'&&process.env.DEMO_ALLOW_HTTP_LOOPBACK==='true';
  if(!local && (origin.protocol!=='https:'||origin.hostname!=='lightspace-docuscout-demo.fly.dev')) throw new Error('Dedicated HTTPS origin required');
  const salt=process.env.DEMO_RATE_SALT;
  if(!salt||salt.length<32)throw new Error('Demo rate salt required');
  if((await pool.query('SELECT version FROM lightspace_demo.hosted_marker')).rows[0]?.version!==1)throw new Error('Hosted fixture marker missing');
  await expireSessions();
  const cleanup=setInterval(()=>expireSessions().catch(()=>console.error('Demo expiry cleanup failed')),600000);cleanup.unref();
  const webRoot=path.resolve(process.env.LIGHTSPACE_WEB_ROOT || '/app/web');
  if(!fs.existsSync(path.join(webRoot,'index.html')))throw new Error('Hosted LightSpace build missing');
  const app=express();app.disable('x-powered-by');app.disable('etag');
  const cookieName=local?'lightspace_demo_local':'__Host-lightspace_demo';
  const cookieOptions={httpOnly:true,secure:!local,sameSite:'lax' as const,path:'/',maxAge:7*86400000};
  const requestIP=(req:express.Request)=>{const supplied=String(req.headers['fly-client-ip']||'');return !local&&isIP(supplied)?supplied:req.socket.remoteAddress||'unknown';};
  app.use((req,res,next)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    // Only the explicit public product pages may be indexed. The fictional marketplace remains private to search.
    res.setHeader('X-Robots-Tag',req.path==='/docuscout/'||req.path==='/docuscout/dealer-quoting-guide.html'?'index, follow':'noindex, nofollow');
    if(!local)res.setHeader('Strict-Transport-Security','max-age=31536000');
    if(req.path.startsWith('/api/')||req.path==='/health')res.setHeader('Cache-Control','no-store');
    if(req.path!=='/health'&&req.headers.host!==origin.host)return res.status(403).json({error:'Unexpected demo host'});
    if(req.headers.origin&&req.headers.origin!==origin.origin)return res.status(403).json({error:'Cross-site demo requests are not allowed'});
    if(req.path.startsWith('/api/')&&['POST','PUT','DELETE','PATCH'].includes(req.method)){
      if(req.headers.origin!==origin.origin||!req.is('application/json'))return res.status(403).json({error:'Same-origin JSON request required'});
    }
    if(req.headers['x-demo-role']||req.headers['x-docuscout-demo'])return res.status(403).json({error:'Local fixture headers are not accepted by the hosted demo'});
    next();
  });
  app.get('/health',async(_req,res)=>{try{await pool.query('SELECT 1');res.json({status:'ready',engine:'docuscout-demo',mode:'demo',paymentStatus:'not_connected',revision:process.env.DEMO_SOURCE_REVISION||'development'});}catch{res.status(503).json({error:'Demo database unavailable'});}});
  app.use('/api',rateLimit({windowMs:60000,limit:240,standardHeaders:'draft-7',legacyHeaders:false,keyGenerator:requestIP,message:{error:'Please slow down and try again in a minute.'}}),express.json({limit:'16kb'}),cookieParser());
  await mountDocuScoutGrowth(app,{local,salt,requestIP});
  const wrap=(fn:(req:express.Request,res:express.Response)=>Promise<any>)=>(req:express.Request,res:express.Response,next:express.NextFunction)=>{fn(req,res).catch(next);};
  const session=(res:express.Response)=>res.locals.session as HostedSession;
  app.post('/api/lightspace/session',wrap(async(req,res)=>{
    z.object({demo:z.literal(true)}).strict().parse(req.body);
    let current=await resolveSession(req.cookies[cookieName]);
    if(!current){const ipHash=createHmac('sha256',salt).update(requestIP(req)).digest('hex');const created=await createSession(ipHash);current=created.session;res.cookie(cookieName,created.token,cookieOptions);}
    res.json({sessionId:current.scopeId,expiresAt:current.expiresAt,mode:'demo'});
  }));
  app.use('/api/lightspace',(req,res,next)=>{resolveSession(req.cookies[cookieName]).then(current=>{
    if(!current)return next(new DemoError(401,'Your demo session expired. Start a new demo.'));
    if(req.headers['x-lightspace-session']!==current.scopeId)return next(new DemoError(401,'This demo session changed in another tab. Reload to continue.'));
    res.locals.session=current;next();
  }).catch(next);});
  app.post('/api/lightspace/session/reset',wrap(async(req,res)=>{z.object({confirm:z.literal(true)}).strict().parse(req.body);await resetSession(session(res));res.clearCookie(cookieName,{...cookieOptions,maxAge:undefined});res.json({reset:true});}));
  app.get('/api/lightspace/orders',wrap(async(_req,res)=>res.json(await listOrders(session(res)))));
  app.get('/api/lightspace/orders/:id',wrap(async(req,res)=>res.json(await getOrder(session(res),req.params.id))));
  app.post('/api/lightspace/orders',wrap(async(req,res)=>res.json(await createOrder(session(res),req.body))));
  for(const [route,stage] of [['sample-delivery','deliveredAt'],['project-actions','tasksAddedAt']] as const)app.post(`/api/lightspace/orders/:id/${route}`,wrap(async(req,res)=>res.json(await advanceOrder(session(res),req.params.id,req.body,stage))));
  async function response(res:express.Response,record:DemoRequest,provider=false){return {...(provider?record:forBuyer(record)),sourceOrder:await getOrder(session(res),record.sourceOrderId)};}
  app.get('/api/lightspace/requests',wrap(async(req,res)=>{const records=await listRequests(typeof req.query.propertyId==='string'?req.query.propertyId:undefined,session(res));res.json(await Promise.all(records.map(r=>response(res,r))));}));
  app.get('/api/lightspace/requests/:id',wrap(async(req,res)=>res.json(await response(res,await getRequest(req.params.id,session(res))))));
  app.post('/api/lightspace/requests',wrap(async(req,res)=>res.json(await response(res,await prepareRequest(req.body,session(res))))));
  app.post('/api/lightspace/requests/:id/simulate-provider-review',wrap(async(req,res)=>{z.object({confirm:z.literal(true)}).strict().parse(req.body);res.json(await response(res,await getRequest(req.params.id,session(res)),true));}));
  app.post('/api/lightspace/requests/:id/simulate-issue',wrap(async(req,res)=>{const {confirm,...identity}=identitySchema.extend({confirm:z.literal(true)}).parse(req.body);res.json(await response(res,await issueQuote(req.params.id,identity,session(res))));}));
  for(const [route,operation] of [['accept',acceptQuote],['simulate-delivery',deliverWork],['review',reviewWork]] as const)app.post(`/api/lightspace/requests/:id/${route}`,wrap(async(req,res)=>res.json(await response(res,await operation(req.params.id,req.body,session(res))))));
  app.use('/api',(_req,res)=>res.status(404).json({error:'Demo endpoint not found'}));
  app.get('/robots.txt',(_req,res)=>res.type('text').send('User-agent: *\nDisallow: /\nAllow: /docuscout/$\nAllow: /docuscout/?\nAllow: /docuscout/dealer-quoting-guide.html$\nAllow: /docuscout/app.js\nAllow: /docuscout/review-mode.js\nAllow: /docuscout/styles.css\nAllow: /docuscout/share/dealer-quoting-v1.png$\nSitemap: '+origin.origin+'/docuscout/sitemap.xml\n'));
  app.use(express.static(webRoot,{index:false,maxAge:3600000}));
  app.get('*',(req,res)=>{if(path.extname(req.path))return res.sendStatus(404);res.setHeader('Cache-Control','no-store');res.sendFile(path.join(webRoot,'index.html'));});
  app.use((error:any,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{
    const status=error instanceof ZodError?400:error instanceof DemoError?error.status:error.status===413?413:error.status===400?400:500;
    res.status(status).json({error:error instanceof ZodError?'Invalid demo request fields':status<500?error.message:'Demo operation unavailable. Please retry shortly.'});
    if(status===500)console.error('Hosted demo operation failed',error.code||error.name);
  });
  const server=app.listen(Number(process.env.PORT||8080),'0.0.0.0',()=>console.log('Hosted fictional LightSpace demo ready'));
  for(const signal of ['SIGTERM','SIGINT'] as const)process.once(signal,()=>{clearInterval(cleanup);server.close(async()=>{await pool.end();process.exit(0);});});
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
