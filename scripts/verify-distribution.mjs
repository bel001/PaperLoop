import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
for(const app of ['web','landing']){
 const dir=`apps/${app}/dist`;
 const text=readFileSync(`${dir}/licenses.txt`,'utf8');
 assert(text.includes('Permission is hereby granted'),'App MIT missing');
 for(const font of ['space-grotesk','inter','jetbrains-mono'])assert(text.includes(`${font}-OFL.txt`),`Font license missing: ${app}/${font}`);
 if(app==='web'){
  for(const name of ['dexie@4.4.7','pdf-lib@1.17.1','qrcode-generator@2.0.4','jsqr@','pako@','tslib@','react@','react-dom@','react-router@','lucide-react@','workbox-window@7.4.1'])assert(text.includes(name),`Runtime license missing: ${name}`);
  assert(text.includes('NOTICE\n'),'Dexie NOTICE missing');
  const sw=readFileSync(`${dir}/licenses-sw.txt`,'utf8');
  for(const name of ['workbox-core@7.4.1','workbox-precaching@7.4.1','workbox-routing@7.4.1'])assert(sw.includes(name),`Worker license missing: ${name}`);
  const worker=readFileSync(`${dir}/sw.js`,'utf8');assert(worker.includes('licenses.txt')&&worker.includes('licenses-sw.txt'),'Distributed licenses not precached');
  if(process.env.PAPERLOOP_BUILD_ID){
   const main=readdirSync(`${dir}/assets`).filter((name)=>/^index-.*\.js$/.test(name)).map((name)=>readFileSync(`${dir}/assets/${name}`,'utf8')).join('\n');
   assert(main.includes(process.env.PAPERLOOP_BUILD_ID),'Final distribution build identity differs');
  }
 }
}
console.log('Both distributions include MIT/font texts; app has all required runtime notices, exact Dexie NOTICE and precached Workbox notices.');
