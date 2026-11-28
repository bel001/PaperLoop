import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
const [originArg,directory,sha,mode='https']=process.argv.slice(2);
const origin=new URL(originArg);assert.equal(origin.pathname,'/');
if(mode==='https')assert.equal(origin.protocol,'https:');else assert(['localhost','127.0.0.1'].includes(origin.hostname),'Local mode restricted to loopback');
const manifest=JSON.parse(readFileSync(join(resolve(directory),'release-manifest.json'),'utf8'));
assert.equal(manifest.sha,sha);assert(['web','landing'].includes(manifest.app));
const app=manifest.app;
const fetchPath=async(path,redirect='follow')=>{const response=await fetch(new URL(path,origin),{redirect,headers:{'Cache-Control':'no-cache'}});assert.equal(new URL(response.url).origin,origin.origin,'Unexpected cross-origin redirect');return response;};
const online=await fetchPath('/release-manifest.json');assert.equal(online.status,200);assert.deepEqual(await online.json(),manifest,'Hosted manifest differs');
for(const [path,file] of Object.entries(manifest.files)){
 if(['_headers','_redirects'].includes(path))continue;
 const response=await fetchPath(`/${path}`);assert.equal(response.status,200,`Status ${path}`);
 const bytes=Buffer.from(await response.arrayBuffer());
 assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sha256,`Hosted content mismatch: ${path}`);
 const cache=response.headers.get('cache-control')??'';
 if(path.startsWith(app==='web'?'assets/':'_astro/'))assert(cache.includes('immutable'),`Immutable cache missing: ${path}`);
 if(['index.html','sw.js','manifest.webmanifest'].includes(path))assert(cache.includes('no-cache'),`Revalidation missing: ${path}`);
 if(path.endsWith('.js'))assert(/javascript/.test(response.headers.get('content-type')??''),`JS MIME: ${path}`);
}
for(const path of app==='web'?['/workspaces','/settings','/w/ws_probe/inventory','/w/ws_probe/documents/doc_probe','/w/ws_probe/history/rev_probe']:['/','/es/']){
 const response=await fetchPath(path);assert.equal(response.status,200,`SPA route: ${path}`);assert(/text\/html/.test(response.headers.get('content-type')??''));assert((response.headers.get('cache-control')??'').includes('no-cache'));
}
for(const path of app==='web'?['/missing.js','/assets/missing.js','/missing.css','/w/ws_probe/missing.js','/w/ws_probe/documents/missing.js','/w/ws_probe/history/missing.js']:['/missing.js','/_astro/missing.js','/missing.css','/no-such-route']){
 const response=await fetchPath(path,'manual');assert.equal(response.status,404,`Missing resource must not become app HTML: ${path}`);const text=await response.text();assert(!text.includes('<div id="root">'),'Missing asset returned app shell');
}
if(app==='web'){const pwa=await fetchPath('/manifest.webmanifest').then((r)=>r.json());assert.equal(pwa.scope,'/');assert.equal(pwa.start_url,'/');}
console.log(`Hosted artifact verified: ${app} ${origin.origin} ${sha}; bytes, MIME, routes, missing files, cache${app==='web'?' and root scope':''}`);
