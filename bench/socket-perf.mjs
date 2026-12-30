// Compare the two example listeners using the same compiled application.
// Run separately from build/test jobs. RSS is the idle listener only.
import assert from "node:assert/strict";
import {execFileSync,spawn} from "../scripts/child.mjs";
import {randomBytes} from "node:crypto";
import {once} from "node:events";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const dir=mkdtempSync(join(tmpdir(),"forma-http-perf-"));
const binary=join(dir,"app");
const token=randomBytes(32).toString("hex");
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith("FORMA_")));
async function measure(command,args) {
  const start=performance.now();
  const child=spawn(command,args,{env:{...env,FORMA_HTTP_TOKEN:token},stdio:["ignore","pipe","inherit"]});
  const exit=once(child,"exit");
  try {
    const [line]=await Promise.race([
      once(child.stdout,"data",{signal:AbortSignal.timeout(5000)}),
      exit.then(()=>{throw Error("Listener failed to start");})
    ]);
    const startup=performance.now()-start;
    const url=line.toString().trim()+"/users/1";
    async function get() {
      const response=await fetch(url,{headers:{authorization:`Bearer ${token}`},signal:AbortSignal.timeout(5000)});
      assert.equal(response.status,200);
      assert.equal(await response.text(),'{"score":40}');
    }
    for (let i=0;i<10;i++) await get();
    const active=performance.now();
    for (let i=0;i<100;i++) await get();
    const rate=100000/(performance.now()-active);
    const rss=Number(execFileSync("ps",["-o","rss=","-p",String(child.pid)],{encoding:"utf8"}));
    assert.ok(rss>0);
    return {startup,rate,rss};
  } finally {
    child.kill();
    await exit;
  }
}
try {
  execFileSync("scripts/build-app",[binary,"examples/http-host.blood.in","--manifest","examples/descriptor-app.json"],{env});
  const results={Blood:[],Node:[]};
  for (let i=0;i<3;i++) {
    results.Blood.push(await measure(binary,["--listen"]));
    results.Node.push(await measure(process.execPath,["examples/serve-http.mjs",binary]));
  }
  for (const [name,runs] of Object.entries(results)) {
    const median=key=>runs.map(r=>r[key]).sort((a,b)=>a-b)[1];
    console.log(name,{startupMs:+median("startup").toFixed(2),requestsPerSecond:Math.round(median("rate")),idleKiB:median("rss")});
  }
} finally { rmSync(dir,{recursive:true,force:true}); }
