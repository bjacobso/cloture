// Mutate only the private native library. Wasm and Python remain clean.
import {cpSync,mkdirSync,readFileSync,writeFileSync,readdirSync,symlinkSync,mkdtempSync} from "node:fs";
import {resolve} from "node:path";
import {execFileSync,spawnSync} from "../scripts/child.mjs";
import assert from "node:assert/strict";
import {features} from "./programs.mjs";

const faults = [
  ["reader",59,'push("\\n")','push("\\t")'],
  ["reader",61,'push("\\t")','push(" ")'],
  ["reader",75,"c == ';'","c == '#'"],
  ["reader",82,"+= 1","+= 2"],
  ["reader",110,"unquote-splicing","unquote"],
  ["infer",17,'atom("Bool"))','atom("Int"))'],
  ["infer",34,'atom("Int")','atom("Bool")'],
  ["infer",36,'atom("Int")','atom("Bool")'],
  ["infer",206,"item, t","t, t"],
  ["infer",264,'atom("Bool")','atom("Int")'],
  ["eval",78,"a < b","a <= b"],
  ["eval",90,"checked_sub","checked_add"],
  ["eval",234,"if ok","if !ok"],
  ["functions",136,"!v","v"],
  ["functions",276,"items.len() - 1 - i","i"],
  ["revisions",89,"old.forms[prior] != file.forms[i]","old.forms[prior] == file.forms[i]"],
  ["revisions",89," || old.signatures[prior] != file.signatures[i]",""],
  ["revisions",104,"dirty.insert(edge.index)","dirty.contains(edge.index)"],
  ["revisions",135,"dirty.insert(edge.index)","!dirty.contains(edge.index)"],
  ["revisions",192,"removed.push(key.clone())","removed.push(path.clone())"]
];
const ported=process.argv.includes("--suites");
const dir=mkdtempSync(resolve("build/faults-"));
console.log(dir);
mkdirSync(`${dir}/build`);
for(const file of [...readdirSync(".").filter(f=>f.endsWith(".blood")),"scripts","native","bench","wasm","conformance"])
  cpSync(file,`${dir}/${file}`,{recursive:true});
const names=["text-search","decimal","expense-import"];
if(ported){
  for(const file of ["examples","preludes"]) cpSync(file,`${dir}/${file}`,{recursive:true});
  symlinkSync(resolve("forma"),`${dir}/forma`);
  for(const name of names) writeFileSync(`${dir}/bench/old-${name}.mjs`,
    execFileSync("git",["show",`c5823c1:bench/${name}.mjs`]));
}else for(const file of ["forma-api.wasm","forma-session-v1.wasm"])
  symlinkSync(resolve("build",file),`${dir}/build/${file}`);
const cases=faults.map(([file,line,from,to])=>{
  const path=`${dir}/${file}.blood`, original=readFileSync(path,"utf8");
  const lines=original.split("\n");
  assert.equal(lines[line-1].split(from).length,2,`${file}:${line} ${lines[line-1]}`);
  lines[line-1]=lines[line-1].replace(from,to);
  return {path,original,changed:lines.join("\n"),name:`${file}:${line}`};
});
const suites=ported?Object.fromEntries(names.flatMap(n=>[[`old-${n}`,[`old-${n}`]],[n,[n]]])):
  {fuzz:["fuzz"],sound:["soundness"],revision:["revise-fuzz"],
  ...Object.fromEntries(Object.keys(features).map(f=>[f,["fuzz","--feature",f]]))};
console.log("id site",...Object.keys(suites));
for(const [id,mutation] of [null,...cases].entries()){
  if(mutation) writeFileSync(mutation.path,mutation.changed);
  execFileSync(process.execPath,[ported?"scripts/build-session.mjs":"scripts/build-native.mjs"],{cwd:dir,timeout:300000});
  if(mutation) writeFileSync(mutation.path,mutation.original);
  const row=[id,mutation?.name??"control"];
  for(const [suite,[file,...args]] of Object.entries(suites)){
    const p=spawnSync(process.execPath,[`bench/${file}.mjs`,"--count","100",...args],
      {cwd:dir,encoding:"utf8",timeout:120000});
    const log=p.stdout+p.stderr;
    writeFileSync(`${dir}/${id}-${suite}.log`,log);
    const failure=ported?/AssertionError|FormaError|Error: \/bench\/suites\/.*expected/:/mismatch|AssertionError|observations|FormaError/;
    if(p.error || p.signal || (p.status && (!id || !failure.test(log))))
      throw p.error??Error(log);
    row.push(p.status?"X":"-");
  }
  if(!ported&&(!id || !row.includes("X"))){
    const fixture=spawnSync("python3",["bench/fault-fixtures.py"],{cwd:dir,encoding:"utf8",timeout:15000});
    writeFileSync(`${dir}/${id}-fixtures.log`,fixture.stdout+fixture.stderr);
    assert.equal(fixture.status,id?1:0,fixture.stderr);
    if(id) assert.match(fixture.stderr,/AssertionError|FormaError/);
  }
  console.log(...row);
  writeFileSync(`${dir}/matrix.txt`,row.join(" ")+"\n",{flag:"a"});
  if(ported) for(let j=2;j<row.length;j+=2)
    assert.ok(row[j]!=="X"||row[j+1]==="X",`lost fault ${id} in ${names[(j-2)/2]}`);
}
