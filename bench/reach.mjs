import assert from "node:assert/strict";
import {generate,random,rules,features} from "./programs.mjs";
import {sample,sequence} from "./samples.mjs";

// Surface syntax before expansion. Count one node per atom or collection;
// prefix punctuation is a token. Strings and comments can contain delimiters.
function measure(source) {
  let size=0, depth=0, max=0;
  for(const [token] of source.matchAll(/;[^\n]*|"(?:\\.|[^"\\])*"|~@|['`~()[\]{}]|[^\s;"'`~()[\]{}]+/gu)){
    if(token.startsWith(";")) continue;
    if(")]}".includes(token)){depth--; continue;}
    size++;
    if("([{".includes(token)) max=Math.max(max,++depth);
  }
  assert.equal(depth,0);
  return [size,max];
}
assert.deepEqual(measure('; []\n(let [s "a )"] `(~@xs))'),[9,2]);
function summary(xs){
  xs.sort((a,b)=>a-b);
  return [0,.5,.95,1].map(p=>xs[Math.max(0,Math.ceil(xs.length*p)-1)]).join("/");
}
function report(name,inputs){
  const measures=inputs.map(measure);
  // No generated identifiers, strings or comments contain digits.
  const normalized=inputs.map(source=>source.replace(/-?\d+/g,"0"));
  console.log(name,new Set(inputs).size,inputs.length,new Set(normalized).size,
    ...[0,1].map(i=>summary(measures.map(m=>m[i]))));
}
const tenK=fn=>Array.from({length:10000},(_,i)=>fn(i));
console.log("suite distinct total without-integers nodes depth (min/median/p95/max)");
for(const [name,list] of Object.entries({fuzz:rules,...features})){
  const rand=random(1);
  report(name,tenK(i=>generate(rand,list[i%list.length],8).source));
}
const sound=random(1),live=random(1);
const triples=tenK(i=>sample(sound,i));
for(const i of [0,1,2]) report(["valid","mutated","boundary"][i],triples.map(t=>t[i].source));
report("sound-stream",triples.flat().slice(0,10000).map(s=>s.source));
const revisions=tenK(()=>sequence(live));
report("snapshots",revisions.flat().slice(0,10000).map(s=>s.source));
report("sequences",revisions.map(steps=>steps.map(s=>s.source+"\n"+s.expr).join("\n")));
