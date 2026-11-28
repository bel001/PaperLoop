// Only called by the owner-approved protected deployment workflow.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { verify } from './release-manifest.mjs';
assert.equal(process.env.GITHUB_REPOSITORY,'bel001/PaperLoop');assert.equal(process.env.GITHUB_REF,'refs/heads/main');assert.equal(process.env.GITHUB_EVENT_NAME,'workflow_dispatch');
const {APPROVED_SHA:sha,CI_RUN_ID:runId,RELEASE_APP:app,CLOUDFLARE_ACCOUNT_ID:account}=process.env;
assert(/^[1-9]\d*$/.test(process.env.CI_RUN_ATTEMPT??''),'Trusted CI attempt identity required');
assert(['web','landing'].includes(app));assert(/^[a-f0-9]{40}$/.test(sha));assert(/^\d+$/.test(runId));assert(/^[a-f0-9]{32}$/.test(account??''),'Owner must configure account ID');
const project=app==='web'?process.env.WEB_PROJECT:process.env.SITE_PROJECT;assert(/^[a-z0-9][a-z0-9-]{0,57}$/.test(project??''),'Owner must configure valid project name');
assert(process.env.CLOUDFLARE_API_TOKEN,'Owner must configure environment token');
verify('.tmp/promotion',{sha,runId,app,attempt:process.env.CI_RUN_ATTEMPT});
assert(!existsSync('functions') && !existsSync('.tmp/promotion/_worker.js'),'Executable Pages backend is forbidden');
const api=async(path)=>{const response=await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${project}${path}`,{headers:{Authorization:`Bearer ${process.env.CLOUDFLARE_API_TOKEN}`}});assert(response.ok,`Cloudflare request failed: ${response.status}`);const json=await response.json();assert(json.success,'Cloudflare API rejected request');return json.result;};
const settings=await api('');assert.equal(settings.production_branch,'main');assert(!settings.source,'Direct Upload project required');
const cli=fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js',import.meta.url));
const child=spawn(process.execPath,[cli,'pages','deploy','.tmp/promotion','--project-name',project,'--branch','main','--commit-hash',sha],{stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_LOG_PATH:'.tmp/wrangler-publish.log'},windowsHide:true});
const [exit]=await once(child,'exit');assert.equal(exit,0,'Upload failed');
const deployments=await api('/deployments?env=production');
const deployment=deployments.find((d)=>d.environment==='production'&&d.deployment_trigger?.metadata?.commit_hash===sha&&d.deployment_trigger?.metadata?.branch==='main');
assert(deployment,'Uploaded approved build not found');
assert.equal(deployment.latest_stage?.name,'deploy');assert.equal(deployment.latest_stage?.status,'success','Deployment did not complete successfully');
assert(!deployment.uses_functions,'Unexpected executable Pages backend');
const url=new URL(deployment.url);assert.equal(url.protocol,'https:');assert(url.hostname.endsWith(`.${project}.pages.dev`),'Deployment belongs to another project');
const productionUrl=`https://${project}.pages.dev`;
const receipt={app,sha,runId,attempt:process.env.CI_RUN_ATTEMPT,project,deploymentId:deployment.id,url:url.href,productionUrl,hostedVerified:false};
writeFileSync('.tmp/deployment-receipt.json',JSON.stringify(receipt,null,2));
for(const origin of [url.origin,productionUrl]){
 const probe=spawn(process.execPath,['scripts/verify-deployment.mjs',origin,'.tmp/promotion',sha],{stdio:'inherit'});
 const [probeExit]=await once(probe,'exit');assert.equal(probeExit,0,'Hosted verification failed; do not mark candidate accepted');
}
receipt.hostedVerified=true;writeFileSync('.tmp/deployment-receipt.json',JSON.stringify(receipt,null,2));
console.log(`Deployment uploaded and checked: ${app} ${sha} ${url.origin} and ${productionUrl}`);
