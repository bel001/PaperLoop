// Keep the raw pnpm reports and their nonzero exits; this is a separate,
// narrowly scoped owner-authorized disposition, NOT a clean audit claim.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const [prodFile,devFile]=process.argv.slice(2);
const parse=(file)=>JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const prod=parse(prodFile);const dev=parse(devFile);
assert(prod.metadata?.vulnerabilities && dev.metadata?.vulnerabilities,'Missing audit metadata / registry failure');
assert(prod.advisories && dev.advisories,'Unsupported audit schema');
assert.equal(Object.keys(prod.advisories).length,0,'Production finding requires independent review');
assert.equal(Object.values(prod.metadata.vulnerabilities).reduce((sum,n)=>sum+n,0),0,'Production metadata reports a finding');
const allowed={
  'GHSA-3g3m-2fjr-6pw4':{id:1244013,module:'glob',version:'11.1.0',fixed:'>=14.0.2'},
  'GHSA-g3hv-75wg-m249':{id:1244623,module:'minimatch',version:'10.2.6',fixed:'>=11.0.1'},
};
for(const advisory of Object.values(dev.advisories)){
 const rule=allowed[advisory.github_advisory_id];
 assert(rule,`New advisory requires review: ${advisory.github_advisory_id}`);
 assert.equal(advisory.id,rule.id);assert.equal(advisory.module_name,rule.module);
 assert.equal(advisory.severity,'moderate');assert.equal(advisory.patched_versions,rule.fixed);
 assert(advisory.findings?.length,'Empty findings');
 for(const finding of advisory.findings){
  assert.equal(finding.version,rule.version);assert.equal(finding.dev,true);assert.equal(finding.bundled,false);
  const suffix=rule.module==='glob'?'glob':'glob>minimatch';
  assert(finding.paths?.length && finding.paths.every((path)=>path===`apps__web>workbox-build>${suffix}`||path===`apps__web>vite-plugin-pwa>workbox-build>${suffix}`),'Finding outside reviewed build subtree');
 }
}
const actual=Object.values(dev.advisories).length;
assert.equal(Object.values(dev.metadata.vulnerabilities).reduce((sum,n)=>sum+n,0),actual,'Inconsistent vulnerability metadata');
console.log(`Audit disposition: ${actual} known moderate build-only finding(s); production set has no reported finding. Raw development audit is not clean.`);
