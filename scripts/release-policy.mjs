import assert from 'node:assert/strict';
export function verifyRun(run,workflow,{repository,sha,runId}){
 assert.equal(String(run.id),String(runId));assert.equal(run.repository?.full_name,repository);assert.equal(run.head_repository?.full_name,repository);
 assert.equal(run.head_branch,'main');assert.equal(run.head_sha,sha);assert.equal(run.event,'push');
 assert.equal(run.status,'completed');assert.equal(run.conclusion,'success');assert.equal(run.pull_requests?.length??0,0);
 assert.equal(workflow.path,'.github/workflows/validate.yml');assert.equal(workflow.id,run.workflow_id);
}
export function verifyArtifact(list,{repository,sha,runId,app,attempt='1'}){
 assert(list.total_count<=100,'Unexpected artifact pagination');
 const matches=list.artifacts.filter((a)=>a.name===`paperloop-${app}-${sha}-${runId}-${attempt}`&&!a.expired);
 assert.equal(matches.length,1,'Exactly one matching trusted artifact required');
 const artifact=matches[0];assert.equal(artifact.workflow_run?.id,Number(runId));assert.equal(artifact.workflow_run?.head_sha,sha);
 assert(/^sha256:[a-f0-9]{64}$/.test(artifact.digest),'Missing artifact digest');
 // Repository is verified on the source run; the artifact is queried only in that run/repository.
 assert.equal(repository,'bel001/PaperLoop');return artifact;
}
