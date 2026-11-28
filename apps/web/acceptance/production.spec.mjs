import { test, expect, chromium } from '@playwright/test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, cpSync, rmSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT, WEB, build, command, preview, delay } from './server.mjs';

const coverage=JSON.parse(readFileSync(new URL('./coverage.json',import.meta.url),'utf8'));
test('production offline acceptance: historical stages and real browser restart', async ({},testInfo)=>{
  const output=resolve(ROOT,'.tmp/phase07/acceptance',`${Date.now()}-${process.pid}`);
  mkdirSync(output,{recursive:true});
  const original=resolve(output,'original-dist');
  const dist=resolve(WEB,'dist');
  const hadDist=existsSync(dist);
  if(hadDist)cpSync(dist,original,{recursive:true});
  const head=execFileSync('git',['-c',`safe.directory=${ROOT}`,'rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();
  const dirty=execFileSync('git',['-c',`safe.directory=${ROOT}`,'status','--porcelain'],{cwd:ROOT,encoding:'utf8'}).trim()!=='';
  const report={schema:1,source:{head,dirty},environment:'Chromium; Browser plugin not available',synthetic:true,started:new Date().toISOString(),historical:[],additional:[],stages:[],passed:false};
  const builds=['a','b','c'].map((suffix)=>`${head.slice(0,12)}-${suffix}`);
  report.fixtureBuildIds=builds;
  let server;let browser;let persistent;
  const start=async()=>{server=await preview();};
  const stop=async()=>{if(server){await server.stop();server=null;}};
  const harness={origin:'http://localhost:4173',output,builds,check(stage,template,label,ok,detail){
    const id=`${template}.${createHash('sha256').update(label).digest('hex').slice(0,12)}`;
    if(report.historical.some((r)=>r.id===id))throw new Error(`Repeated historical check ID: ${id}`);
    report.historical.push({id,template,stage,label,passed:!!ok,detail,kind:'historical'});
    writeFileSync(resolve(output,'assertions.json'),JSON.stringify(report,null,2));
  }};
  try {
    await stop(); await build(builds[0],output); await start();
    browser=await chromium.launch();
    const newContext=browser.newContext.bind(browser);
    browser.newContext=async(...args)=>{const context=await newContext(...args);context.setDefaultTimeout(15_000);context.setDefaultNavigationTimeout(30_000);return context;};
    const initial=await browser.newContext({locale:'en-US'}).then((c)=>c.newPage());
    for(const stage of coverage.stages){
      const name=stage.name;
      expect(createHash('sha256').update(readFileSync(new URL(`./${name}.js`,import.meta.url),'utf8').replaceAll('\r\n','\n')).digest('hex'),`Historical source changed without trace review: ${name}`).toBe(stage.originalSha256);
      if(name.includes('s2-'))await stop();
      if(name.includes('s4-')){await stop();await build(builds[1],output);await start();}
      if(name.includes('s5a-'))await stop();
      if(name.includes('s5b-')){await build(builds[2],output);await start();}
      const before=report.historical.length;
      const run=(await import(`./stages/${name}.mjs`)).default;
      const result=await run(initial,harness);
      report.stages.push({name,log:result?.log??[],assertions:report.historical.length-before});
      writeFileSync(resolve(output,'assertions.json'),JSON.stringify(report,null,2));
      if(result?.log?.some((line)=>/^(ERROR|SKIP)/.test(line)))throw new Error(`Stage ${name} returned error/skip; see original evidence`);
      const records=report.historical.slice(before);
      expect(records.filter((r)=>!r.passed),`Failures in ${name}`).toEqual([]);
      for(const entry of stage.templates){
        const alternative=coverage.alternativeGroups?.find((group)=>group.includes(entry.id));
        expect(records.some((r)=>alternative?alternative.includes(r.template):r.template===entry.id),`Historical template/group not executed: ${entry.id}`).toBe(true);
      }
      // Preserve all source assertions. Aggregate discrepancies are recorded,
      // rather than drop an assertion to reproduce an inaccurate old total.
      report.stages.at(-1).historicalReportedCount=stage.historicalReportedCount;
      report.stages.at(-1).countDifference=records.length-stage.historicalReportedCount;
      expect(records.length,`Preserved source assertion count: ${name}`).toBe(stage.expectedPreservedAssertions);
      if(name.includes('s2-')){
        const docs=result.documents;
        const photos=[
          ['photo-A7.jpg','en',7,11,0],['photo-B6.jpg','es',6,19,0],
          ['photo-A7-again.jpg','en',7,23,0],['photo-B6-again.jpg','es',6,31,0],
          ['photo-A8-changed.jpg','en',8,37,0],['photo-A7-curled.jpg','en',7,41,0.03],
        ];
        const render=async([file,locale,digit,seed,bend])=>{
          const pdf=docs.find((doc)=>doc.locale===locale);
          await command([resolve(WEB,'acceptance/render-synthetic-photo.mjs'),'--pdf',resolve(output,pdf.file),'--out',resolve(output,file),'--marks',`0:withdraw:1:${digit}`,'--seed',String(seed),'--angle','4','--keystone','0.06','--blur','1','--noise','14','--shadow','0.35','--bend',String(bend)],{log:resolve(output,`${file}.log`)});
        };
        for(let i=0;i<photos.length;i+=2){const results=await Promise.allSettled(photos.slice(i,i+2).map(render));for(const result of results)if(result.status==='rejected')throw result.reason;}
      }
    }
    expect(report.historical).toHaveLength(coverage.expectedPreservedSourceAssertions);
    await browser.close();browser=null;
    // Separate persistent-profile test: new coverage, not a historic pass.
    const profile=resolve(output,'profile');
    persistent=await chromium.launchPersistentContext(profile,{locale:'en-US',headless:true});
    let page=persistent.pages()[0];await page.goto(`${harness.origin}/workspaces`);
    await page.locator('[data-testid=offline-chip][data-state=ready]').first().waitFor();
    const exportFile=readdirSync(output).find((name)=>name.startsWith('paperloop-')&&name.endsWith('.json'));
    expect(exportFile,'Real export from the synthetic scan/merge stage required').toBeTruthy();
    await page.setInputFiles('[data-testid=import-file]',resolve(output,exportFile));await page.waitForURL(/\/w\/ws_/);
    const workspace=page.url();
    const snapshot=()=>page.evaluate(async()=>{
      const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('paperloop');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
      const stores={};
      for(const name of [...db.objectStoreNames].sort()){
        const rows=await new Promise((resolve,reject)=>{const request=db.transaction(name).objectStore(name).getAll();request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
        const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows)));
        stores[name]={count:rows.length,hash:[...new Uint8Array(hash)].map((n)=>n.toString(16).padStart(2,'0')).join('')};
      }db.close();return stores;
    });
    const domainBefore=await snapshot();
    const browserPid=async(context)=>{const session=await context.browser().newBrowserCDPSession();const info=await session.send('SystemInfo.getProcessInfo');await session.detach();return info.processInfo.find((p)=>p.type==='browser').id;};
    const oldPid=await browserPid(persistent);
    const before=await page.evaluate(()=>({workspace:localStorage.getItem('paperloop.lastWorkspace'),locale:document.documentElement.lang}));
    await persistent.close();persistent=null; // close() waits for the owned browser process to terminate.
    const alive=(pid)=>{try{process.kill(pid,0);return true;}catch(error){if(error.code==='ESRCH')return false;throw error;}};
    for(let i=0;i<50&&alive(oldPid);i++)await delay(100);
    expect(alive(oldPid),'Old browser process must actually terminate').toBe(false);
    await stop();
    persistent=await chromium.launchPersistentContext(profile,{locale:'en-US',headless:true,offline:true});
    const newPid=await browserPid(persistent);expect(newPid).not.toBe(oldPid);
    page=persistent.pages()[0];await page.goto(workspace);
    await expect(page.locator('h1')).toContainText('Food bank');
    await expect(page.locator('[data-testid=offline-chip][data-state=ready]').first()).toBeAttached();
    expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
    expect(await page.evaluate(()=>localStorage.getItem('paperloop.lastWorkspace'))).toBe(before.workspace);
    expect(await snapshot()).toEqual(domainBefore);
    await page.goto(`${workspace}/inventory`);await expect(page.locator('main')).toContainText('0 boxes');
    await page.goto(`${workspace}/history`);await expect(page.locator('main')).toContainText('Merged 2 physical documents');
    await page.goto(`${workspace}/scanner`);await expect(page.locator('h1')).toHaveText('Scan document');
    report.additional.push({id:'restart.full-browser',passed:true,oldPid,newPid,oldProcessTerminated:true,domainStoresUnchanged:true,profilePreserved:true,serverStopped:true,browserClosedAndRelaunched:true,inventoryHistoryAndScannerOffline:true});
    await page.screenshot({path:resolve(output,'restart-offline.png')});
    report.passed=true;
  } finally {
    await persistent?.close();await browser?.close();await stop();
    report.finished=new Date().toISOString();
    writeFileSync(resolve(output,'assertions.json'),JSON.stringify(report,null,2));
    // Fixture builds must never replace the release artifact already validated
    // by CI. Restore its exact bytes; no rebuild after testing/approval.
    if(hadDist){rmSync(dist,{recursive:true,force:true});cpSync(original,dist,{recursive:true});}
    // Profiles deliberately remain local; CI uploads only this explicit evidence subtree.
    await testInfo.attach('assertions',{path:resolve(output,'assertions.json'),contentType:'application/json'});
    for(const name of readdirSync(output).filter((name)=>name.endsWith('.png')||/^document-.*\.pdf$/.test(name))){
      await testInfo.attach(`synthetic-${name}`,{path:resolve(output,name),contentType:name.endsWith('.png')?'image/png':'application/pdf'});
    }
  }
});
