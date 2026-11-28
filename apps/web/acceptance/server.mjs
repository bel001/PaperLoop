import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { resolve } from 'node:path';
import { createWriteStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const WEB = resolve(ROOT, 'apps/web');
export const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export async function reachable(port=4173) {
  return new Promise((resolve) => {
    const socket=createConnection({port,host:'127.0.0.1'});
    socket.setTimeout(500); socket.once('connect',()=>{socket.destroy();resolve(true);});
    socket.once('error',()=>resolve(false)); socket.once('timeout',()=>{socket.destroy();resolve(false);});
  });
}
export async function command(args, {cwd=ROOT,env={},log}={}) {
  const child=spawn(process.execPath,args,{cwd,env:{...process.env,...env},windowsHide:true,stdio:['ignore','pipe','pipe']});
  const stream=log ? createWriteStream(log) : null;
  if(stream){child.stdout.pipe(stream);child.stderr.pipe(stream);} else {child.stdout.pipe(process.stdout);child.stderr.pipe(process.stderr);}
  const [exit,signal]=await once(child,'exit');
  if(stream) await new Promise((resolve)=>stream.end(resolve));
  if(exit!==0) throw new Error(`Command failed (${exit ?? signal}): ${args.join(' ')}`);
}
export async function build(id,output) {
  if(await reachable()) throw new Error('Stop owned preview before rebuilding');
  await command([resolve(WEB,'node_modules/vite/bin/vite.js'),'build'],{cwd:WEB,env:{PAPERLOOP_BUILD_ID:id},log:resolve(output,`build-${id}.log`)});
  await command([resolve(WEB,'scripts/check-precache.mjs')],{log:resolve(output,`precache-${id}.log`)});
}
export async function preview() {
  if(await reachable()) throw new Error('Port 4173 already occupied; refusing to kill an unrelated server');
  const child=spawn(process.execPath,[resolve(WEB,'node_modules/vite/bin/vite.js'),'preview','--host','127.0.0.1','--port','4173','--strictPort'],{cwd:WEB,windowsHide:true,stdio:'ignore'});
  let stopped=false;
  const stop=async()=>{if(stopped)return;stopped=true;const exited=once(child,'exit');child.kill();await exited;if(await reachable())throw new Error('Owned preview did not stop');};
  for(let i=0;i<100;i++){if(child.exitCode!==null)throw new Error('Preview exited before readiness');if(await reachable())return {child,stop};await delay(100);}
  await stop();throw new Error('Preview readiness timeout');
}
