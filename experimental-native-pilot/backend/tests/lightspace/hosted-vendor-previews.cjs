// Non-payable sample acceptance. Downloads must match the frozen provider artifact.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require(process.env.DOCUSCOUT_PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.LIGHTSPACE_TEST_ORIGIN || 'http://127.0.0.1:4323';
assert.ok(process.env.LIGHTSPACE_VENDOR_SAMPLE, 'Set LIGHTSPACE_VENDOR_SAMPLE to the frozen Bidgrove JSON');
const sample = JSON.parse(fs.readFileSync(process.env.LIGHTSPACE_VENDOR_SAMPLE, 'utf8'));
assert.ok(process.env.LIGHTSPACE_DOCUSCOUT_SAMPLE, 'Set LIGHTSPACE_DOCUSCOUT_SAMPLE to the frozen original-engine JSON');
const docuscout = JSON.parse(fs.readFileSync(process.env.LIGHTSPACE_DOCUSCOUT_SAMPLE, 'utf8'));
assert.equal(docuscout.fictional, true);
assert.equal(docuscout.priceContext.docuscoutServiceFee, null);
assert.equal(docuscout.record.collectedCents, 0);
assert.equal(sample.fictional, true);
assert.equal(sample.offer.purchasable, false);
assert.equal(sample.prepared.serviceFee, null);
assert.doesNotMatch(JSON.stringify(sample), /internalBinding|inputDigest|preparationDigest|sourceSha256/);
const output = path.resolve('hosted-evidence.local/vendor-browser-' + Date.now());
fs.mkdirSync(output, { recursive: true });
const evidence = { origin: base, passed: false, widths: [], downloads: [], errors: [], externalRequests: [], mutations: [] };
let browser;
(async () => {
  browser = await chromium.launch({ headless: true, ...(process.env.DOCUSCOUT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.DOCUSCOUT_CHROMIUM_EXECUTABLE } : {}) });
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 950 }, serviceWorkers: 'block' });
    await context.route('**/*', route => {
      const r = route.request(), u = new URL(r.url());
      if (u.origin !== base) { evidence.externalRequests.push(u.origin); return route.abort(); }
      if (r.method() !== 'GET' && u.pathname !== '/api/lightspace/session') evidence.mutations.push({ path: u.pathname, method: r.method() });
      return route.continue();
    });
    const page = await context.newPage();
    page.on('pageerror', e => evidence.errors.push(e.message));
    const property = 'fernwood';
    const companies = [['BirdEye Farm','land-review'], ['PipesXYZ','pipesxyz-property-passport'], ['DocuScout','docuscout-project-record'], ['Bidgrove','bidgrove-quote-pack'], ['Canopy Rankings','canopy-product-listing-clarity']];
    await page.goto(base + '/tour?property=' + property);
    await page.getByRole('heading', { name: /From land evidence/ }).waitFor();
    for (const [provider, id] of companies) {
      const link = page.getByRole('link', { name: 'Explore ' + provider, exact: true });
      await link.waitFor();
      assert.equal(await link.getAttribute('href'), `/services/${id}?property=${property}`);
    }
    assert.match(await page.getByRole('region', { name: 'Product readiness' }).innerText(), /not built/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: path.join(output, width + '-tour.png'), fullPage: true });
    await page.getByRole('link', { name: 'Explore five company offers', exact: true }).click();
    await page.waitForURL(base + '/marketplace?property=' + property);
    await page.getByRole('link', { name: 'Explore DocuScout', exact: true }).waitFor();
    assert.equal(await page.locator('.company-offer').count(), 5);
    await page.screenshot({ path: path.join(output, width + '-marketplace.png'), fullPage: true });
    await page.goto(base + '/marketplace?property=' + property + '&matched=1');
    await page.getByRole('button', { name: 'Showing suggested matches', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Illustrative specialists 5', exact: true }).getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.company-offer').count(), 0);
    await page.getByRole('button', { name: 'Showing suggested matches', exact: true }).click();
    await page.getByRole('button', { name: 'Find my matches', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Illustrative specialists 5', exact: true }).getAttribute('aria-pressed'), 'true');
    assert.equal(new URL(page.url()).searchParams.get('property'), property);
    await page.getByRole('button', { name: 'Company offers 5', exact: true }).click();
    await page.getByRole('link', { name: 'Explore DocuScout', exact: true }).waitFor();
    assert.equal(await page.locator('.company-offer').count(), 5);
    for (const [provider, id] of companies) {
      await page.getByRole('link', { name: 'Explore ' + provider, exact: true }).click();
      await page.waitForURL(base + `/services/${id}?property=${property}`);
      const returns = page.locator('.company-return');
      assert.equal(await returns.getByRole('link', { name: 'Return to the property', exact: true }).getAttribute('href'), '/properties/' + property);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.locator(`a[href="/services/${id}/sample?property=${property}"]`).first().click();
      await page.waitForURL(base + `/services/${id}/sample?property=${property}`);
      await page.getByRole('heading', { level: 1 }).waitFor();
      assert.match(await page.locator('body').innerText(), /sample|fictional|historical/i);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.goBack();
      await page.waitForURL(base + `/services/${id}?property=${property}`);
      await returns.getByRole('link', { name: 'All five company offers', exact: true }).click();
      await page.waitForURL(base + '/marketplace?property=' + property);
      await page.getByRole('link', { name: 'Explore DocuScout', exact: true }).waitFor();
      assert.equal(await page.locator('.company-offer').count(), 5);
    }
    await page.getByRole('link', { name: 'Explore DocuScout', exact: true }).click();
    await page.getByRole('heading', { name: 'By proposal. Orders closed.', exact: true }).waitFor();
    await page.getByRole('link', { name: 'View the project record', exact: true }).click();
    await page.waitForURL(base + '/services/docuscout-project-record/sample?property=' + property);
    await page.getByRole('heading', { name: docuscout.title, exact: true }).waitFor();
    assert.match(await page.locator('body').innerText(), /archived, fictional Moss House example is separate from your selected property/);
    assert.match(await page.locator('body').innerText(), /not DocuScout.s service fee/);
    for (const artifact of docuscout.artifacts) {
      const pending = page.waitForEvent('download');
      await page.getByRole('button', { name: artifact.name, exact: true }).click();
      const download = await pending, bytes = fs.readFileSync(await download.path());
      assert.equal(bytes.toString('utf8'), artifact.content);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), artifact.sha256);
      evidence.downloads.push({ width, provider: 'DocuScout', name: artifact.name, sha256: artifact.sha256 });
    }
    assert.equal(await page.getByRole('link', { name: 'Try the existing demo workflow', exact: true }).getAttribute('href'), '/services/land-review/sample?property=' + property);
    await page.evaluate(() => window.scrollTo(0, 0));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.ok((await page.locator('.skip-link').boundingBox()).y < 0);
    await page.screenshot({ path: path.join(output, width + '-docuscout.png'), fullPage: true });
    await page.getByRole('link', { name: 'Return to the property', exact: true }).click();
    await page.waitForURL(base + '/properties/' + property);
    await page.goto(base + '/checkout/docuscout-project-record?property=' + property);
    await page.getByRole('heading', { name: 'This offer is a preview.', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: /Create demo order|Pay|Checkout|Purchase/ }).count(), 0);
    await page.goto(base + '/services/bidgrove-quote-pack?property=moss-house');
    await page.getByRole('heading', { name: 'Orders are not open.', exact: true }).waitFor();
    await page.getByRole('link', { name: 'Preview quote pack' }).click();
    await page.getByRole('heading', { name: '$820.00 in quoted work.' }).waitFor();
    assert.match(await page.locator('body').innerText(), /service fee is undefined/);
    for (const artifact of sample.prepared.artifacts) {
      const pending = page.waitForEvent('download');
      await page.getByRole('button', { name: artifact.name, exact: true }).click();
      const download = await pending;
      const bytes = fs.readFileSync(await download.path());
      assert.equal(bytes.toString('utf8'), artifact.content);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), artifact.sha256);
      evidence.downloads.push({ width, name: artifact.name, sha256: artifact.sha256 });
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.evaluate(() => window.scrollTo(0, 0));
    assert.ok((await page.locator('.skip-link').boundingBox()).y < 0);
    await page.screenshot({ path: path.join(output, width + '-bidgrove.png'), fullPage: true });
    await page.goto(base + '/checkout/bidgrove-quote-pack?property=moss-house');
    await page.getByRole('heading', { name: 'This offer is a preview.', exact: true }).waitFor();
    assert.match(await page.locator('body').innerText(), /LightSpace orders are not open/);
    assert.equal(await page.getByRole('button', { name: /Create demo order|Pay|Checkout|Purchase/ }).count(), 0);
    await page.goto(base + '/services/canopy-product-listing-clarity/sample?property=moss-house');
    await page.getByRole('heading', { name: 'From a finding to a clear edit.' }).waitFor();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download sample pack' }).click();
    const download = await pending;
    const bytes = fs.readFileSync(await download.path());
    assert.equal(createHash('sha256').update(bytes).digest('hex'), 'b38e3de1d9f249aecad02ccb512c04958326ceb1a0f4196aa3d442124550cc6b');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.evaluate(() => window.scrollTo(0, 0));
    assert.ok((await page.locator('.skip-link').boundingBox()).y < 0);
    await page.screenshot({ path: path.join(output, width + '-canopy.png'), fullPage: true });
    evidence.widths.push(width);
    await context.close();
  }
  assert.deepEqual(evidence.errors, []);
  assert.deepEqual(evidence.externalRequests, []);
  assert.deepEqual(evidence.mutations, []);
  evidence.passed = true;
  console.log('PASS five-contribution tour, original provider downloads, closed checkout and no mutations at desktop/phone widths');
})().catch(e => { evidence.errors.push(e.message); console.error(e); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(evidence, null, 2));
  console.log(output);
});
