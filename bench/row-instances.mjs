// Check the printed inferred scheme independently of the signature checker.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {load} from "./wasm.mjs";
import {random} from "./programs.mjs";

const check=await load(readFileSync("build/forma-api.wasm"),"check");
const rand=random(1), pick=xs=>xs[rand(xs.length)];
const scalar=()=>pick(["Bool","Int","String"]);
const tree=text=>{
  const tokens=text.match(/[()[\]{}]|[^\s()[\]{}]+/g);
  const close={"(":")","[":"]","{":"}"};
  function read(){
    const t=tokens.shift();
    assert.ok(t);
    if(!Object.hasOwn(close,t)) return t;
    const xs=[t];
    while(tokens[0]!==close[t]) xs.push(read());
    tokens.shift();
    return xs;
  }
  const result=read();
  assert.equal(tokens.length,0);
  return result;
};
function instance(scheme,signature){
  const parts=scheme.split(" => ");
  const inferred=tree(parts.pop()), actual=tree(signature);
  const env=new Map();
  function bind(name,value){
    if(!env.has(name)) env.set(name,value);
    return JSON.stringify(env.get(name))===JSON.stringify(value);
  }
  function match(p,t){
    if(typeof p==="string") return /^[a-z]$/.test(p)?bind(p,t):p===t;
    if(p[0]!==t[0]) return false;
    if(p[0]==="{"){
      const fields=new Map();
      for(let i=1;i<t.length;i+=2) fields.set(t[i],t[i+1]);
      for(let i=1;i<p.length;i+=2){
        if(p[i]==="&") return bind(p[i+1],[...fields].sort());
        if(!fields.has(p[i])||!match(p[i+1],fields.get(p[i]))) return false;
        fields.delete(p[i]);
      }
      return fields.size===0;
    }
    if(p[0]==="["){
      // In this generator each effect input binds a single fresh tail.
      const labels=t.slice(1).sort();
      if(p.length===3&&p[1]==="&"&&typeof p[2]==="string"&&!env.has(p[2]))
        return bind(p[2],labels);
      const result=new Set();
      for(let i=1;i<p.length;i++){
        if(p[i]!=="&"){ result.add(p[i]); continue; }
        const tail=p[++i], mask=Array.isArray(tail);
        if(mask) assert.equal(tail[1],"without");
        for(const k of env.get(mask?tail[2]:tail))
          if(!mask||!tail.slice(3).includes(k)) result.add(k);
      }
      return JSON.stringify([...result].sort())===JSON.stringify(labels);
    }
    return p.length===t.length&&p.slice(1).every((x,i)=>match(x,t[i+1]));
  }
  return match(inferred,actual)&&parts.every(c=>{
    const [,op,label,...tails]=tree(c);
    assert.equal(op,"has");
    return tails.some(v=>env.get(v).includes(label));
  });
}

const cache=new Map(),counts={};
function trial(kind,pre,body,sig,valid){
  const def=`(define f ${body})`;
  const key=pre+def;
  if(!cache.has(key)) cache.set(key,check(key).split("f : ").at(-1));
  const inferred=cache.get(key),context=`${key}\n${inferred}\n${sig}`;
  assert.equal(instance(inferred,sig),valid,context);
  let accepted=true;
  try{ check(`${pre}(signature f ${sig}) ${def}`); }
  catch(e){
    assert.match(e.message,/^input:\d+:\d+:/);
    assert.doesNotMatch(e.message,/budget|internal|exhaust/i);
    accepted=false;
  }
  assert.equal(accepted,valid,context);
  const bucket=counts[kind]??={accepted:0,rejected:0};
  bucket[accepted?"accepted":"rejected"]++;
}
const other=t=>t==="Int"?"Bool":"Int";
const record=obj=>`{${Object.entries(obj).map(([k,v])=>`:${k} ${v}`).join(" ")}}`;
const pre="(error Lost Int) (error Bad Int) (service Log (signature msg (-> Int (Effect Int)))) ";
const action=(t,es,rs)=>`(Effect ${t} [${es.join(" ")}] [${rs.join(" ")}])`;
for(let i=0;i<1000;i++){
  const [x,y]=pick([["x","y"],["y","z"],["z","x"]]);
  const fields={[x]:scalar(),[y]:scalar()};
  if(rand(2)) fields.extra=scalar();
  const arg=record(fields);
  for(const ok of [true,false]){
    const out=ok?fields[y]:other(fields[y]);
    trial("get","","[r] r."+y,`(-> ${arg} ${out})`,ok);
    const updated={...fields,[x]:fields[y]};
    if(!ok) updated[y]=out;
    trial("assoc","",`[r] (assoc r :${x} r.${y})`,`(-> ${arg} ${record(updated)})`,ok);
  }
  const mode=i%3;
  const labels=()=>["Lost","Bad","Log.msg"].filter(()=>rand(2));
  const a=labels(), b=labels(), union=[...new Set([...a,...b])];
  const remove=[null,"Lost","Log.msg"][mode];
  const effect=(t,xs)=>action(t,xs.filter(k=>k!=="Log.msg"),xs.filter(k=>k==="Log.msg"));
  const seq="(effect (let [x (await a)] (await b)))";
  const expr=[seq,`(catch ${seq} (Lost e) (succeed 0))`,`(provide {:Log.msg (fn [x] x)} ${seq})`][mode];
  const result=mode===1?"Int":scalar();
  const args=`${effect(scalar(),a)} ${effect(result,b)}`;
  const left=union.filter(k=>k!==remove);
  const wrong=left.includes("Bad")?left.filter(k=>k!=="Bad"):[...left,"Bad"];
  for(const xs of [left,wrong])
    trial(["await","catch","provide"][mode],pre,`[a b] ${expr}`,
      `(-> ${args} ${effect(result,xs)})`,xs===left&&(!remove||union.includes(remove)));
}
for(const {accepted,rejected} of Object.values(counts)) assert.ok(accepted&&rejected);
// Compare quantified constraints on the finite alphabet {Lost,Bad}.
// A stronger premise can require Lost on just one side of the sequence.
const def="(define f [a b] (catch (effect (let [x (await a)] (await b))) (Lost e) (succeed 0)))";
const inferred=check(pre+def).split("f : ").at(-1);
const subsets=[[],["Lost"],["Bad"],["Lost","Bad"]];
let quantified=0;
for(const clause of ["","Lost e","Lost f","Lost e f","Bad e f"]){
  for(const mask of [true,false]){
    const tail=v=>mask?`(without ${v} Lost)`:v;
    const sig=`(-> (Effect Int [& e] []) (Effect Int [& f] []) (Effect Int [& ${tail("e")} & ${tail("f")}] []))`;
    const declared=clause?`(where (has ${clause}) ${sig})`:sig;
    let specializes=true;
    for(const e of subsets) for(const f of subsets){
      const [key,...vars]=clause.split(" ");
      if(clause&&!vars.some(v=>({e,f})[v].includes(key))) continue;
      const out=[...new Set([...e,...f])].filter(k=>!mask||k!=="Lost");
      const ground=`(-> ${action("Int",e,[])} ${action("Int",f,[])} ${action("Int",out,[])})`;
      if(!instance(inferred,ground)) specializes=false;
    }
    const run=()=>check(`${pre}(signature f ${declared}) ${def}`);
    if(specializes){ run(); quantified++; }
    else assert.throws(run,/missing has constraint|expected .*got/);
  }
}
assert.equal(quantified,3);
console.log("Seed 1, signature instances:",JSON.stringify(counts),"; 3/10 quantified signatures accepted");
