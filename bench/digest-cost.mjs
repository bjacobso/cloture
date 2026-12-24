import {spawnSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";

const dir=mkdtempSync("build/digest-");
const prefix=readFileSync("bench/digest-prefix.lisp","utf8");
try{
  for(const size of [64,1024,1<<20,16<<20]){
    const input="a".repeat(size);
    for(const mode of process.argv.includes("--prefix")?["schedule"]:["schedule","sha256"]){
      const file=`${dir}/input.lisp`;
      writeFileSync(file,mode==="schedule"?`${prefix}\n(probe "${input}")`:`(sha256 "${input}")`);
      const start=performance.now();
      const result=spawnSync("./forma",["run",file],{encoding:"utf8",timeout:60000});
      const ms=(performance.now()-start).toFixed(1);
      if(result.error||result.signal) throw result.error??Error(result.signal);
      const value=(result.stdout||result.stderr).trim();
      console.log(mode,size,ms+" ms",value.slice(0,160));
      if(mode==="sha256"){
        assert.equal(result.status,0);
        assert.equal(JSON.parse(value),createHash("sha256").update(input).digest("hex"));
      }else if(size===64){
        assert.equal(result.status,0);
        assert.equal(value,"242742810");
      }
      else if(result.status) assert.match(value,/budget exhausted|limit/);
    }
  }
}finally{rmSync(dir,{recursive:true,force:true});}
