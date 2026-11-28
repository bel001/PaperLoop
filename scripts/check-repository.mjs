import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z']).toString().split('\0').filter(Boolean);
const forbidden=/(^|\/)(node_modules|dist|\.tmp|\.cache|\.playwright-mcp|test-results|playwright-report|profiles?)(\/|$)|\.(log|har|tsbuildinfo)$|(^|\/)\.env(?:$|\.(?!example$))/i;
const secrets=[/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/,/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,/\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b/];
const privatePath=/[A-Za-z]:[\\/]+Users[\\/]+[A-Za-z0-9_.-]+[\\/]|\/(?:Users|home)\/[A-Za-z0-9_.-]+\//;
const findings=[];
for(const path of new Set(paths)){
 if(forbidden.test(path))findings.push(`${path}: forbidden artifact`);
 const data=readFileSync(path);if(data.subarray(0,8000).includes(0))continue;
 const text=data.toString('utf8');
 if(secrets.some((pattern)=>pattern.test(text)))findings.push(`${path}: credential pattern`);
 if(privatePath.test(text))findings.push(`${path}: private machine path`);
}
if(findings.length){console.error(findings.join('\n'));process.exit(1);}
// Negative control without writing or committing a real token.
if(!secrets.some((pattern)=>pattern.test('ghp_'+'A'.repeat(36))))throw new Error('Secret scanner negative control failed');
console.log(`Repository scan passed: ${new Set(paths).size} source paths; no matching secret/private-path/forbidden artifact patterns.`);
