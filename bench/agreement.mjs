import {spawnSync} from "../scripts/child.mjs";
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {isDeepStrictEqual} from "node:util";
import {load} from "./wasm.mjs";

const {cases} = JSON.parse(readFileSync("conformance/cases.json"));
const wasm = await load(readFileSync("build/forma.wasm"));
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("FORMA_")));
const dir = mkdtempSync(join(tmpdir(),"forma-agreement-"));
const path = join(dir,"input.lisp");
const failure = message => ({failure:message.trimEnd().replace(/^.*?:\d+:\d+: /,"")});
function native(source) {
  writeFileSync(path,source);
  const p = spawnSync("./forma",[path],{encoding:"utf8",env,timeout:5000});
  if (p.error || ![0,1].includes(p.status)) throw p.error ?? Error(`CLI: ${p.signal ?? p.status}`);
  return p.status ? failure(p.stderr) : {value:p.stdout.trimEnd()};
}
function dynamic(source) {
  try { return {value:wasm(source)}; }
  catch (e) { return failure(e.message); }
}

const rows = new Map(cases.map(c => [c.id.split(".")[0],Array(6).fill(0)]));
const total = Array(6).fill(0);
try {
  for (const {id,source,expect,unchecked} of cases) {
    if (!("value" in expect)) continue;
    const expected = unchecked?.failure ? {failure:unchecked.failure} : unchecked ?? {value:expect.value};
    for (const [i,observe] of [native,dynamic].entries()) {
      const result = observe(source);
      const column = 3*i + ("failure" in result ? 2 : result.value === expect.value ? 0 : 1);
      rows.get(id.split(".")[0])[column]++;
      total[column]++;
      if (!isDeepStrictEqual(expected,result)) {
        console.error(id, i ? "Wasm" : "native", {expected,result});
        process.exitCode = 1;
      }
    }
  }
} finally { rmSync(dir,{recursive:true,force:true}); }
console.log("| Rule | Native same | Different | Failed | Wasm same | Different | Failed |");
console.log("|---|---:|---:|---:|---:|---:|---:|");
for (const [rule,counts] of [...rows,["Total",total]]) console.log(`| ${rule} | ${counts.join(" | ")} |`);
