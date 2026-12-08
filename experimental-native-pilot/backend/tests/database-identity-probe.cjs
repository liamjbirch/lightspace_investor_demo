// Exercise the actual compiled application pool, without starting HTTP or providers.
const fs = require('node:fs');
let pool;
(async () => {
  pool = require('/app/backend/dist/config/database').getPool();
  const c = await pool.connect();
  try {
    const row = (await c.query('SELECT current_database() AS database')).rows[0];
    const s = c.connection.stream;
    const peer = s.getPeerCertificate?.();
    console.log(JSON.stringify({ connected: true, database: row.database, encrypted: s.encrypted === true,
      authorized: s.authorized === true, authorizationError: s.authorizationError || null,
      peerCN: peer?.subject?.CN, peerSAN: peer?.subjectaltname, protocol: s.getProtocol?.(),
      caFilePresent: Boolean(process.env.DOCUSCOUT_DATABASE_CA_FILE && fs.existsSync(process.env.DOCUSCOUT_DATABASE_CA_FILE)) }));
  } finally { c.release(); }
})().catch(e => { console.log(JSON.stringify({ connected: false, code: e.code || e.message })); process.exitCode = 1; })
  .finally(() => pool?.end());
