import assert from "node:assert/strict";
import {load} from "./wasm.mjs";
import {readFileSync} from "node:fs";

const bytes=readFileSync("build/forma-api.wasm");
export const run=await load(bytes,"run");
export function measure(label,source,expected="42"){
  const costs={};
  for(const [key,max] of Object.entries({steps:1e6,depth:128,memoryBytes:64<<20})){
    let lo=-1,hi=max;
    assert.equal(run(source,{[key]:hi}),expected);
    while(lo+1<hi){
      const mid=Math.floor((lo+hi)/2);
      try{assert.equal(run(source,{[key]:mid}),expected);hi=mid;}
      catch(e){if(!/budget|depth limit/.test(e.message)) throw e;lo=mid;}
    }
    costs[key]=hi;
  }
  const times=[];
  for(let i=0;i<111;i++){
    const t=performance.now();
    assert.equal(run(source),expected);
    if(i>=10) times.push((performance.now()-t)*1000);
  }
  console.log(label,costs,Math.round(times.sort((a,b)=>a-b)[50]),"µs median");
}
