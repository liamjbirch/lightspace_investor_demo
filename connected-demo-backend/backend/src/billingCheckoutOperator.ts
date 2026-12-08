import fs from 'node:fs';
import { prepareCheckoutIntent } from './services/billingCheckoutIntents';
import { BillingContractError } from './services/billingFulfillment';
import { getPool } from './config/database';

// Internal process entrypoint, not an HTTP purchase authorization surface.
// Requires explicit reviewed input and separate TEST activation configuration.
if (require.main === module) {
  (async () => {
    if (process.argv.length !== 3) throw new Error('Provide one reviewed TEST contract JSON file');
    const source = process.argv[2] === '/dev/stdin' ? 0 : process.argv[2];
    const result = await prepareCheckoutIntent(JSON.parse(fs.readFileSync(source, 'utf8')));
    process.stdout.write(JSON.stringify(result) + '\n');
  })().catch(error => {
    process.stderr.write(JSON.stringify({ error: error instanceof BillingContractError ? error.message : 'TEST preparation failed; retry only under the recorded intent',
      status: error instanceof BillingContractError ? error.status : 503 }) + '\n');
    process.exitCode = 1;
  }).finally(async () => { if (process.env.POSTGRES_URL) await getPool().end(); });
}
