// macOS sampling of just the local benchmark subprocess, never a running host.
import {spawn,execFileSync} from "../scripts/child.mjs";
import {resolve} from "node:path";
import {readFileSync} from "node:fs";
import {once} from "node:events";
import {batch} from "../examples/expenses/batch.mjs";

const input=JSON.stringify({inputs:batch(100000).inputs,metered:false});
const compiler=process.env.BLOOD??"blood", blood=compiler.includes("/")?resolve(compiler):compiler;
const cwd=resolve("build/library-loop"), exe=resolve(cwd,"profile");
execFileSync(blood,["build","--symbols","-o",exe],{cwd,stdio:["ignore","inherit","inherit"]});
const child=spawn(exe,[],{stdio:["pipe","ignore","inherit"]});
const finished=once(child,"exit");
const sample=spawn("/usr/bin/sample",[String(child.pid),"2","1","-file","build/library-loop/sample.txt"],
  {stdio:["ignore","inherit","inherit"]});
child.stdin.end(input);
const [[status],[sampleStatus]]=await Promise.all([finished,once(sample,"exit")]);
if(status||sampleStatus) throw Error(`host ${status}, sample ${sampleStatus}`);
const graph=readFileSync(`${cwd}/sample.txt`,"utf8").split("Total number in stack")[0].split("\n");
for(const name of ["assess_with_limits","initialize","copy_cost","frame_cost","invoke_item","access","tick"]){
  let active=Infinity, count=0;
  for(const line of graph){
    const m=line.match(/^(\D+)(\d+) (.*)$/);
    if(!m) continue;
    const depth=m[1].length;
    if(depth<=active) active=Infinity;
    if(depth<active&&m[3].startsWith(`blood$compiled_compiled.engine.${name}$`)){
      count+=Number(m[2]);
      active=depth;
    }
  }
  console.log(`${name}: ${count} inclusive samples`);
}
