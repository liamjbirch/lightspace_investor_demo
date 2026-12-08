#!/usr/bin/env node
// Dedicated local fixture. Never connects to the original restored database.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const { Pool } = require('../../backend/node_modules/pg');
const root = path.resolve(__dirname, '../..');
const runtime = path.join(__dirname, 'runtime.local');
const file = path.join(runtime, 'state.json');
const dockerEnv = { ...process.env, DOCKER_HOST: process.env.LIGHTSPACE_DOCKER_HOST || 'unix:///Users/jamesdykstra/.colima/birdeye-recovery/docker.sock', DOCKER_CONFIG: process.env.LIGHTSPACE_DOCKER_CONFIG || '/Users/jamesdykstra/.config/docuscout-recovery/docker-cli' };
delete dockerEnv.DOCKER_CONTEXT;
const docker = (...args) => execFileSync('docker', args, { env: dockerEnv, encoding: 'utf8', stdio: ['ignore','pipe','pipe'] }).trim();
const command = process.argv[2] || 'start';
let state;
async function stopApi() {
  if (!state?.pid) return;
  try {
    const args = execFileSync('ps', ['-p', String(state.pid), '-o', 'command='], { encoding: 'utf8' });
    if (!args.includes(path.join(root,'backend/dist/demo/lightspaceServer.js'))) return;
    process.kill(state.pid, 'SIGTERM');
    for (let i=0;i<100;i++) {
      try { process.kill(state.pid,0); } catch { return; }
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    throw new Error('Previous demo API is still draining; try again shortly');
  } catch(error) { if (error.code === 'ESRCH' || error.status === 1) return; throw error; }
}
async function ready() {
  try { const r = await fetch('http://127.0.0.1:4318/health'); return r.ok && (await r.json()).engine === 'docuscout-demo'; } catch { return false; }
}
async function main() {
  fs.mkdirSync(runtime, { recursive: true, mode: 0o700 });
  if (fs.existsSync(file)) state = JSON.parse(fs.readFileSync(file));
  if (command === 'status') { console.log(JSON.stringify({ ready: await ready(), database: state?.databaseName || null, url: 'http://127.0.0.1:4318' })); return; }
  if (command === 'stop') {
    await stopApi();
    if (state?.container) docker('stop', state.container);
    console.log('Stopped demo processes; retained the dedicated fictional database.'); return;
  }
  if (command !== 'start') throw new Error('Use start, stop or status');
  if (await ready()) { console.log('Demo is ready: http://127.0.0.1:4318'); return; }
  // Restart only this runner's own unhealthy process, never another app on the port.
  await stopApi();
  execFileSync('npm', ['run','build'], { cwd: path.join(root,'backend'), stdio:'inherit' });
  if (!state) {
    const suffix = randomBytes(4).toString('hex');
    state = { container: `docuscout-lightspace-${suffix}-pg`, network: `docuscout-lightspace-${suffix}`, volume: `docuscout-lightspace-${suffix}-data`, databaseName: `docuscout_saved_quote_fixture_lightspace_${suffix}`, password: randomBytes(24).toString('hex') };
    fs.writeFileSync(file, JSON.stringify(state, null, 2), { mode: 0o600 });
  }
  let exists = false;
  try { docker('container','inspect',state.container); exists = true; } catch {}
  if (!exists) {
    try { docker('network','inspect',state.network); } catch {
      docker('network','create','--subnet',process.env.LIGHTSPACE_DEMO_SUBNET || '10.234.18.0/24',state.network);
    }
    docker('volume','create',state.volume);
    dockerEnv.POSTGRES_PASSWORD = state.password;
    docker('run','-d','--pull=never','--name',state.container,'--network',state.network,
      '-p','127.0.0.1:55438:5432','--mount',`type=volume,src=${state.volume},dst=/var/lib/postgresql/data`,
      '-e','POSTGRES_PASSWORD','-e',`POSTGRES_DB=${state.databaseName}`,'postgres:17');
  } else docker('start',state.container);
  const url = `postgresql://postgres:${state.password}@127.0.0.1:55438/${state.databaseName}`;
  const db = new Pool({ connectionString: url, connectionTimeoutMillis: 1000 });
  for(let i=0;i<80;i++) { try { await db.query('SELECT 1'); break; } catch(error) { if(i===79) throw error; await new Promise(resolve=>setTimeout(resolve,250)); } }
  const count = Number((await db.query("SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")).rows[0].count);
  if (count === 0) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const sqlFiles = ['database/schema.sql', ...fs.readdirSync(path.join(root,'backend/migrations')).filter(f=>f.endsWith('.sql') && f !== '012_add_product_description.sql').sort().map(f=>`backend/migrations/${f}`), 'integrations/lightspace/schema.sql'];
      for(const sqlFile of sqlFiles) await client.query(fs.readFileSync(path.join(root,sqlFile),'utf8'));
      await client.query('COMMIT');
    } catch(error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  }
  if ((await db.query('SELECT label FROM lightspace_demo.fixture_marker')).rows[0]?.label !== 'fictional-lightspace-v1') throw new Error('Unexpected database, refusing startup');
  await db.end();
  const log = fs.openSync(path.join(runtime,'server.log'),'a',0o600);
  const child = spawn(process.execPath,['--require',path.join(root,'backend/tests/outbound-guard.cjs'),path.join(root,'backend/dist/demo/lightspaceServer.js')], {
    cwd:path.join(root,'backend'), detached:true, stdio:['ignore',log,log], env: {
      PATH:process.env.PATH, HOME:runtime, NODE_ENV:'test', PORT:'4318', POSTGRES_URL:url,
      DOCUSCOUT_FIXTURE_DATABASE_URL:url, DOCUSCOUT_LIGHTSPACE_DEMO:'fictional-local-only',
      LOG_STDOUT_ONLY:'true', LOG_LEVEL:'error', AWS_EC2_METADATA_DISABLED:'true', DB_POOL_MAX:'8', DB_POOL_IDLE_MS:'1000',
    },
  });
  state.pid = child.pid; fs.writeFileSync(file, JSON.stringify(state,null,2), { mode:0o600 }); child.unref(); fs.closeSync(log);
  for(let i=0;i<80;i++) { if(await ready()) { console.log('Demo ready: http://127.0.0.1:4318'); console.log('Original DocuScout + fictional PostgreSQL. Payment not connected.'); return; } await new Promise(resolve=>setTimeout(resolve,250)); }
  throw new Error(`Readiness failed; inspect ${path.join(runtime,'server.log')}`);
}
main().catch(error=> { console.error(error.message); process.exitCode=1; });
