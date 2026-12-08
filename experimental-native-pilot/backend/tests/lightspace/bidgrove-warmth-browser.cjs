// Focused acceptance of the bounded Bidgrove listing release. No real orders.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { chromium } = require(process.env.DOCUSCOUT_PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.LIGHTSPACE_TEST_ORIGIN;
assert.ok(base && process.env.LIGHTSPACE_VENDOR_SAMPLE && process.env.LIGHTSPACE_TEST_OTHER_REQUEST_ID);
const sample = JSON.parse(fs.readFileSync(process.env.LIGHTSPACE_VENDOR_SAMPLE));
const output = path.resolve(process.env.LIGHTSPACE_WARMTH_OUTPUT);
assert.ok(!fs.existsSync(output), 'Preserve previous acceptance evidence'); fs.mkdirSync(output, { recursive: true });
const evidence = { origin: base, passed: false, widths: [], downloads: [], errors: [], externalRequests: [], mutations: [], visitorIsolation: [] };
let browser, page;
(async () => {
  browser = await chromium.launch({ headless: true, executablePath: process.env.DOCUSCOUT_CHROMIUM_EXECUTABLE });
  for (const width of [1512, 390]) {
    const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 1000 }, serviceWorkers: 'block' });
    await context.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== base) { evidence.externalRequests.push(url.origin); return route.abort(); }
      if (req.method() !== 'GET' && url.pathname !== '/api/lightspace/session') evidence.mutations.push({ path: url.pathname, method: req.method() });
      return route.continue();
    });
    page = await context.newPage(); page.on('pageerror', e => evidence.errors.push(e.message));
    await page.goto(base + '/marketplace?property=moss-house');
    const card = page.locator('.company-offer').filter({ hasText: 'Bidgrove Quote Pack' });
    await card.getByText('Good work deserves a clear quote.', { exact: true }).waitFor();
    assert.equal(await page.locator('.company-offer').count(), 5);
    for (const id of ['land-review', 'pipesxyz-property-passport', 'docuscout-project-record', 'canopy-product-listing-clarity']) {
      assert.equal(await page.locator('.company-offer a[href="/services/' + id + '?property=moss-house"]').count(), 1);
    }
    await card.getByRole('link', { name: 'See a sample quote', exact: true }).click();
    await page.waitForURL(base + '/services/bidgrove-quote-pack?property=moss-house');
    await page.getByRole('heading', { name: 'Good work. Clear expectations.', exact: true }).waitFor();
    assert.match(await page.locator('body').innerText(), /Orders are not open/);
    const details = page.locator('.bidgrove-offer details'); assert.equal(await details.count(), 3);
    for (const summary of await details.locator('summary').all()) await summary.click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: path.join(output, width + '-offer.png'), fullPage: true });
    await page.getByRole('link', { name: 'See a sample quote', exact: true }).click();
    await page.waitForURL(base + '/services/bidgrove-quote-pack/sample?property=moss-house');
    await page.getByRole('heading', { name: '$820.00 in quoted work.', exact: true }).waitFor();
    assert.match(await page.locator('body').innerText(), /service fee is undefined/);
    for (const artifact of sample.prepared.artifacts) {
      const pending = page.waitForEvent('download');
      await page.getByRole('button', { name: artifact.name, exact: true }).click();
      const download = await pending, bytes = fs.readFileSync(await download.path());
      const sha = createHash('sha256').update(bytes).digest('hex');
      assert.equal(sha, artifact.sha256); assert.equal(bytes.toString('utf8'), artifact.content);
      evidence.downloads.push({ width, name: artifact.name, sha256: sha });
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: path.join(output, width + '-sample.png'), fullPage: true });
    const back = page.locator('.company-return').getByRole('link', { name: 'Return to the property', exact: true });
    assert.equal(await back.getAttribute('href'), '/properties/moss-house'); await back.click();
    await page.waitForURL(base + '/properties/moss-house');
    await page.getByRole('heading', { name: 'Moss House Retreat', exact: true }).waitFor();
    const current = await context.request.post(base + '/api/lightspace/session', { headers: { Origin: base }, data: { demo: true } });
    assert.equal(current.status(), 200); const session = await current.json();
    const other = await context.request.get(base + '/api/lightspace/requests/' + encodeURIComponent(process.env.LIGHTSPACE_TEST_OTHER_REQUEST_ID), { headers: { 'X-LightSpace-Session': session.sessionId } });
    assert.equal(other.status(), 404); evidence.visitorIsolation.push({ width, otherVisitorRequest: 404 });
    await page.goto(base + '/checkout/bidgrove-quote-pack?property=moss-house');
    await page.getByRole('heading', { name: 'This offer is a preview.', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: /Create demo order|Pay|Checkout|Purchase/ }).count(), 0);
    evidence.widths.push(width); await context.close();
  }
  assert.deepEqual(evidence.errors, []); assert.deepEqual(evidence.externalRequests, []); assert.deepEqual(evidence.mutations, []);
  evidence.passed = true; console.log('PASS Bidgrove listing, original downloads, property return, five offers, visitor isolation and closed checkout at desktop/phone widths.');
})().catch(async error => { evidence.failure = error.message; console.error(error); process.exitCode = 1; if (page && !page.isClosed()) await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); }).finally(async () => {
  if (browser) await browser.close(); fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(evidence, null, 2)); console.log(output);
});
