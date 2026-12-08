// Exercise the accepted original app on loopback only during recovery rehearsal.
const http = require('node:http');
(async () => {
  const runtime = await require('../dist/standalone').createStandaloneApp();
  const server = http.createServer(runtime.app);
  await new Promise(resolve => server.listen(Number(process.env.PORT), '127.0.0.1', resolve));
  process.once('SIGTERM', async () => {
    runtime.drain(); server.closeIdleConnections();
    await new Promise(resolve => server.close(resolve)); await runtime.closeDatabase();
  });
})().catch(error => { process.stderr.write('FICTIONAL_RECOVERY_RUNTIME_FAILED ' + error.message + '\n'); process.exitCode = 1; });
