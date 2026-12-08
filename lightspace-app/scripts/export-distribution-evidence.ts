import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { productLink, productPaths } from '../src/distribution-model.ts';

// Aggregate implementation receipt only. No visitor identifiers or commercial KPI estimates.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const handoffPath = 'release-handoffs/growth-distribution-2026-11-18-v3';
const read = (path: string) => JSON.parse(readFileSync(resolve(root, path), 'utf8'));
const packageRecord = read(`${handoffPath}/package.json`);
const acceptance = read(`${handoffPath}/local-acceptance.json`);
if (acceptance.frontendSource !== packageRecord.candidateCommit || acceptance.focusedTests.failed !== 0) throw new Error('Acceptance does not match the frozen source');
const manifestBytes = readFileSync(resolve(root, handoffPath, 'frontend-manifest.json'));
if (createHash('sha256').update(manifestBytes).digest('hex') !== packageRecord.frontendManifestSha256) throw new Error('Frontend manifest changed');
const publicPath = 'design/growth-distribution-pipes-readback.json';
const previousRelease = read('design/growth-distribution-public-readback.json');
const publicReadback = existsSync(resolve(root, publicPath)) ? read(publicPath) : null;
const live = publicReadback?.passed === true && publicReadback.frontendSource === packageRecord.candidateCommit;
const activeRelease = live ? publicReadback : previousRelease;
const now = new Date().toISOString();
const result = {
  schema_version: 1, kind: 'distribution_surface', surface: 'lightspace', auxiliary: true,
  observed_at: now, status: live ? 'live' : 'handoff_ready',
  active_release: {url:activeRelease.shareUrl || previousRelease.shareUrl, frontend_revision:activeRelease.frontendSource, runtime_revision:activeRelease.runtimeRevision, verified_at:activeRelease.checkedAt},
  release: { url: 'https://lightspace-docuscout-demo.fly.dev/choose-tools', frontend_revision: packageRecord.candidateCommit,
    runtime_revision: live ? publicReadback.runtimeRevision : null, status: live ? 'live_verified' : 'awaiting_connected_owner',
    public_readback: live ? publicPath : null },
  changed_links: productPaths.map(p => ({product:p.id, sample_path:p.samplePath,
    destination:productLink(p.id,'selector','unknown'), operator_destination:productLink(p.id,'selector','operator'),
    repeat_value:p.repeatValue, subscription_activation:'No LightSpace subscription enabled'})),
  tests: {focused_tests:acceptance.focusedTests.passed, result:'passed', source: `${handoffPath}/local-acceptance.json`,
    original_samples:'unchanged source and artifact hashes', operator_visits:'Explicit QA labels; excluded from customer claims',
    public_result:live ? 'passed' : 'pending'},
  handoff: {instructions:'PIPESXYZ-READINESS-RELEASE-HANDOFF.md', package:`${handoffPath}/package.json`, hosted_files:packageRecord.files},
  incremental_paid_tools_usd:0, new_cloud_resources:0,
  commercial_metrics:'Not a KPI product. Use the five product-owned exports; unknown traffic and all operator/fixture activity are excluded.',
  native_payments:'unbuilt; orders closed',
  next_bottleneck:live ? 'Observe genuine product activation and qualified interest in product-owned records.' : 'Connected owner imports the PipesXYZ readiness follow-up, preserving the current combined runtime, followed by independent public readback.',
  limitations:['Links carry attribution but do not themselves prove downstream capture, qualified buyers, subscriptions or revenue.',
    'Standalone products keep their own eligibility, operating limits and terms.',
    'BirdEye QA beyond a page visit must use its explicit example purpose; do not submit a real listing during operator review.'],
};
const destination=process.argv[2];
if (!destination) throw new Error('Provide the absolute lightspace-surface.json export path');
if (!destination.startsWith('/') || !destination.endsWith('/lightspace-surface.json')) throw new Error('Expected an absolute auxiliary export path');
mkdirSync(dirname(destination),{recursive:true});
writeFileSync(destination,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({path:destination,status:result.status,frontend:packageRecord.candidateCommit}));
