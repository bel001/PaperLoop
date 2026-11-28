import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifyRun, verifyArtifact } from './release-policy.mjs';
import { inventory, verify } from './release-manifest.mjs';
import { spawnSync } from 'node:child_process';
const inputs={repository:'bel001/PaperLoop',sha:'a'.repeat(40),runId:'42',app:'web'};
const run={id:42,repository:{full_name:inputs.repository},head_repository:{full_name:inputs.repository},head_branch:'main',head_sha:inputs.sha,event:'push',status:'completed',conclusion:'success',pull_requests:[],workflow_id:7};
const workflow={id:7,path:'.github/workflows/validate.yml'};
test('accepts a successful main push in the expected repository/workflow',()=>verifyRun(run,workflow,inputs));
for(const [label,change] of [
 ['fork',{head_repository:{full_name:'other/fork'}}],['wrong branch',{head_branch:'dev'}],['unapproved SHA',{head_sha:'b'.repeat(40)}],
 ['PR run',{event:'pull_request'}],['failed run',{conclusion:'failure'}],['unfinished run',{status:'in_progress'}],
 ['wrong run',{id:43}],['PR association',{pull_requests:[{number:1}]}],['other repository',{repository:{full_name:'other/repository'}}],
])test(`rejects ${label}`,()=>assert.throws(()=>verifyRun({...run,...change},workflow,inputs)));
test('rejects another workflow',()=>assert.throws(()=>verifyRun(run,{...workflow,path:'.github/workflows/other.yml'},inputs)));
const artifact={id:10,name:`paperloop-web-${inputs.sha}-42-1`,expired:false,digest:`sha256:${'a'.repeat(64)}`,workflow_run:{id:42,head_sha:inputs.sha}};
test('accepts one artifact bound to approved run and SHA',()=>assert.equal(verifyArtifact({total_count:1,artifacts:[artifact]},inputs).id,10));
for(const [label,change] of [['expired',{expired:true}],['missing digest',{digest:null}],['foreign run',{workflow_run:{id:43,head_sha:inputs.sha}}],['foreign SHA',{workflow_run:{id:42,head_sha:'b'.repeat(40)}}]])test(`rejects ${label} artifact`,()=>assert.throws(()=>verifyArtifact({total_count:1,artifacts:[{...artifact,...change}]},inputs)));
test('rejects duplicate matching artifacts',()=>assert.throws(()=>verifyArtifact({total_count:2,artifacts:[artifact,artifact]},inputs)));
test('rejects an artifact from another CI attempt',()=>assert.throws(()=>verifyArtifact({total_count:1,artifacts:[artifact]},{...inputs,attempt:'2'})));
test('detects modified, extra and deleted artifact files',()=>{
 const dir=mkdtempSync(join(tmpdir(),'paperloop-release-'));
 try{
  writeFileSync(join(dir,'index.html'),'original');
  const manifest={...inputs,branch:'main',files:inventory(dir)};
  writeFileSync(join(dir,'release-manifest.json'),JSON.stringify(manifest));verify(dir,inputs);
  writeFileSync(join(dir,'index.html'),'modified');assert.throws(()=>verify(dir,inputs));
  writeFileSync(join(dir,'index.html'),'original');writeFileSync(join(dir,'extra.js'),'extra');assert.throws(()=>verify(dir,inputs));
  rmSync(join(dir,'extra.js'));rmSync(join(dir,'index.html'));assert.throws(()=>verify(dir,inputs));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('artifact inventory rejects executable edge code and source maps',()=>{
 const dir=mkdtempSync(join(tmpdir(),'paperloop-forbidden-'));
 try{for(const name of ['_worker.js','debug.js.map','.env']){writeFileSync(join(dir,name),'forbidden');assert.throws(()=>inventory(dir));rmSync(join(dir,name));}}
 finally{rmSync(dir,{recursive:true,force:true});}
});
const clean={advisories:{},metadata:{vulnerabilities:{info:0,low:0,moderate:0,high:0,critical:0}}};
const known={...clean,advisories:{'1244013':{id:1244013,module_name:'glob',github_advisory_id:'GHSA-3g3m-2fjr-6pw4',severity:'moderate',patched_versions:'>=14.0.2',findings:[{version:'11.1.0',dev:true,bundled:false,paths:['apps__web>workbox-build>glob']}]}},metadata:{vulnerabilities:{info:0,low:0,moderate:1,high:0,critical:0}}};
for(const label of ['known only','new advisory','changed version','outside subtree','production finding','registry error'])test(`audit disposition: ${label}`,()=>{
 const dir=mkdtempSync(join(tmpdir(),'paperloop-audit-'));
 try{
  const prod=structuredClone(clean);const dev=structuredClone(known);const advisory=dev.advisories['1244013'];
  if(label==='new advisory')advisory.github_advisory_id='GHSA-unreviewed';
  if(label==='changed version')advisory.findings[0].version='11.2.0';
  if(label==='outside subtree')advisory.findings[0].paths=['another-package>glob'];
  if(label==='production finding')prod.metadata.vulnerabilities.high=1;
  writeFileSync(join(dir,'prod.json'),JSON.stringify(prod));writeFileSync(join(dir,'dev.json'),label==='registry error'?'{}':JSON.stringify(dev));
  const result=spawnSync(process.execPath,['scripts/audit-policy.mjs',join(dir,'prod.json'),join(dir,'dev.json')]);
  assert.equal(result.status===0,label==='known only');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
