// No Blood dependencies: an adapter receives only the sources and IDs.
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {isDeepStrictEqual} from "node:util";

const {version,cases:all}=JSON.parse(readFileSync(new URL("./cases.json",import.meta.url)));
const external=process.argv.slice(2);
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
const input=JSON.stringify({version,cases:cases.map(({id,source,trace})=>({id,source,trace}))});
const adapter=fileURLToPath(new URL("./blood.mjs",import.meta.url));
const commands=external.length ? [external] : ["native","wasm"].map(target=>[process.execPath,adapter,target]);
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
