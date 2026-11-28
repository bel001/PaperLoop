import { writeFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
const [directory,app]=process.argv.slice(2);assert(['web','landing'].includes(app));
const dir=resolve(directory);assert(existsSync(join(dir,'index.html')) && existsSync(join(dir,'licenses.txt')) && existsSync(join(dir,'404.html')),'Build and licenses required first');
const paths=['/workspaces','/settings','/w/:workspaceId',...['inventory','history','history/:revisionId','documents','documents/:documentId','documents/:documentId/transcribe','scanner','conflicts','more'].map((path)=>`/w/:workspaceId/${path}`)];
const revalidate=['/','/index.html','/404.html','/licenses.txt','/licenses-sw.txt','/sw.js','/manifest.webmanifest','/release-manifest.json','/workspaces','/settings','/w/*'];
if(app==='landing')revalidate.push('/es','/es/','/es/index.html');
writeFileSync(join(dir,'_headers'),revalidate.map((path)=>`${path}\n  Cache-Control: no-cache\n  X-Content-Type-Options: nosniff`).join('\n\n')+`\n\n/${app==='web'?'assets':'_astro'}/*\n  Cache-Control: public, max-age=31536000, immutable\n  X-Content-Type-Options: nosniff\n`);
if(app==='web'){
 // Pages canonicalizes index.html to /. Proxy the canonical root to retain
 // the original deep-link URL. Before route parameters, proxy file-like URLs
 // to an intentionally absent path: Pages' native root 404 supplies status 404.
 // These guards are static host rules, not Functions or executable edge code.
 const missing='/__paperloop_missing_resource__';assert(!existsSync(join(dir,missing.slice(1))),'Reserved 404 target must stay absent');
 const guards=Array.from({length:4},(_,n)=>'/w/'+Array.from({length:n},(_,i)=>`:p${i}/`).join('')+':filename.:extension');
 writeFileSync(join(dir,'_redirects'),[...guards.map((path)=>`${path} ${missing} 200`),...paths.map((path)=>`${path} / 200`)].join('\n')+'\n');
}
console.log(`Prepared static Pages ${app} controls. Routing is a candidate until the full HTTP probe passes on the target host.`);
