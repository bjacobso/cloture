// No Blood dependencies: an adapter receives only the sources and IDs.
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {isDeepStrictEqual} from "node:util";

const external=process.argv.slice(2);
const unchecked=external[0]==="--unchecked";
if (unchecked) external.shift();
const {version,cases:all}=JSON.parse(readFileSync(new URL(unchecked?"./unchecked.json":"./cases.json",import.meta.url)));
if (unchecked) {
  const checked=JSON.parse(readFileSync(new URL("./cases.json",import.meta.url)));
  for (const {id,source,expect,unchecked:override} of checked.cases) {
    if (!Object.hasOwn(expect,"value")) continue;
    const observed=override?.failure ? override.diagnostic : {value:override?.value??expect.value};
    all.push({id,source,expect:observed});
  }
}
const coverage=external[0]==="--coverage";
if (unchecked && coverage) throw Error("Coverage applies to the checked rules");
if (coverage) external.shift();
let cases=all;
if (external[0]==="--rules") {
  external.shift();
  const selected=new Set(external.shift().split(","));
  const rules=new Set(all.map(c=>c.id.split(".")[0]));
  for (const rule of selected) if (!rules.has(rule)) throw Error(`Unknown rule ${rule}`);
  cases=all.filter(c=>selected.has(c.id.split(".")[0]));
  console.log(`Selected ${cases.length}/${all.length}; excluded rules: ${[...rules].filter(r=>!selected.has(r)).join(", ")}`);
}
const ids=new Set();
for (const {id,source,expect} of cases) {
  if (!id || ids.has(id) || !source || !expect) throw Error(`Invalid fixture ${id}`);
  ids.add(id);
}
if (coverage) {
  const spec=readFileSync(new URL("../SPEC.md",import.meta.url),"utf8");
  const rules=[...spec.matchAll(/^### ([A-Z]\d+) ·/gm)].map(m=>m[1]);
  const counts=new Map(rules.map(rule=>[rule,[0,0]]));
  for (const {id,expect,unchecked} of all) {
    const row=counts.get(id.split(".")[0]);
    if (!row) throw Error(`Unknown fixture rule ${id}`);
    // Distinct fixtures: an erasure exception exercises the A1 boundary.
    const boundary = unchecked && (unchecked.failure || unchecked.value !== expect.value);
    row[expect.phase || boundary ? 1 : 0]++;
  }
  console.log("rule success rejection-or-boundary");
  for (const [rule,[ok,edge]] of counts) {
    console.log(rule,ok,edge);
    if (ok<3 || edge<2) process.exitCode=1;
  }
  if (process.exitCode) throw Error("Coverage requires three successes and two rejections or boundaries per rule");
  console.log(`${rules.length} rules meet the 3+2 floor across ${all.length} fixtures`);
  if (!external.length) process.exit(0);
}
const input=JSON.stringify({version,cases:cases.map(({id,source,trace})=>({id,source,trace}))});
const adapter=fileURLToPath(new URL("./blood.mjs",import.meta.url));
const commands=external.length ? [external] : ["native","wasm"].map(target=>[process.execPath,adapter,target]);
if (unchecked && !external.length)
  commands.push(["python3","-I","-S",fileURLToPath(new URL("./reference.py",import.meta.url))]);
for (const [command,...args] of commands) {
  const p=spawnSync(command,args,{input,encoding:"utf8",timeout:30000,maxBuffer:8<<20});
  if (p.error || p.status!==0) throw p.error??Error(p.stderr||`Adapter failed: ${p.signal??p.status}`);
  const response=JSON.parse(p.stdout);
  if (response.version!==version || !Array.isArray(response.results) || response.results.length!==cases.length)
    throw Error("Protocol version or result count mismatch");
  const results=new Map(response.results.map(({id,actual})=>[id,actual]));
  let passed=0;
  for (const {id,expect} of cases) {
    if (isDeepStrictEqual(results.get(id),expect)) passed++;
    else console.error(id,{expect,actual:results.get(id)});
  }
  console.log(`${version} ${response.implementation}: ${passed}/${cases.length} passed`);
  if (passed!==cases.length) process.exitCode=1;
}
