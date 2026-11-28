import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, lstatSync } from 'node:fs';
import { resolve, relative, join } from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

export function inventory(folder){
 const files={};
 function walk(dir){for(const name of readdirSync(dir).sort()){
  const path=join(dir,name);const stat=lstatSync(path);assert(!stat.isSymbolicLink(),'Artifact symlinks forbidden');
  const nameInArtifact=relative(folder,path).replaceAll('\\','/');
  assert(!/(^|\/)(functions|node_modules|\.git|\.wrangler|profile)(\/|$)|(^|\/)_worker\.js$|\.map$|(^|\/)\.env/.test(nameInArtifact),'Forbidden backend/private/debug artifact');
  if(stat.isDirectory())walk(path);else if(nameInArtifact!=='release-manifest.json')files[nameInArtifact]={sha256:createHash('sha256').update(readFileSync(path)).digest('hex'),bytes:stat.size};
 }}walk(folder);return files;
}
export function verify(folder,expected){
 const manifest=JSON.parse(readFileSync(join(folder,'release-manifest.json'),'utf8'));
 assert.equal(manifest.repository,'bel001/PaperLoop');assert.equal(manifest.branch,'main');
 assert.equal(manifest.sha,expected.sha);assert.equal(manifest.runId,expected.runId);
 if(expected.attempt!==undefined)assert.equal(manifest.attempt,expected.attempt,'CI attempt mismatch');
 assert.equal(manifest.app,expected.app);assert.deepEqual(inventory(folder),manifest.files,'Artifact content/checksum mismatch');
 assert(Object.keys(manifest.files).length>0,'Empty artifact');return manifest;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [mode,folder,app,sha,runId,attempt=process.env.GITHUB_RUN_ATTEMPT??'0']=process.argv.slice(2);assert(/^[a-f0-9]{40}$/.test(sha),'Full approved SHA required');assert(/^\d+$/.test(runId),'CI run ID required');assert(/^\d+$/.test(attempt));
 if(mode==='create'){
  if(process.env.GITHUB_ACTIONS==='true'){
   assert.equal(process.env.GITHUB_REPOSITORY,'bel001/PaperLoop');assert.equal(process.env.GITHUB_EVENT_NAME,'push');assert.equal(process.env.GITHUB_REF,'refs/heads/main');
   assert.equal(process.env.GITHUB_SHA,sha);assert.equal(process.env.GITHUB_RUN_ID,runId);
  }
  const manifest={schema:1,repository:'bel001/PaperLoop',branch:'main',sha,runId,attempt,app,files:inventory(resolve(folder))};
  writeFileSync(join(folder,'release-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 }else if(mode==='verify')verify(resolve(folder),{app,sha,runId,attempt});else throw new Error('Expected create or verify');
 console.log(`Release manifest ${mode}: ${app} ${sha} run ${runId}`);
}
