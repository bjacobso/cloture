import assert from "node:assert/strict";
import {execFileSync as run} from "../scripts/child.mjs";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {createSession} from "../wasm/session.mjs";
import {library} from "../backends/blood/library.mjs";
import {moduleText} from "../backends/effect/generate.ts";
import {check} from "../backends/effect/verify.mjs";

run(process.execPath,["scripts/unicode-tables.mjs"]);
const inputs=["","ABCß","İIıi","Σ","ΣΣΣ","ΟΣ","ΌΣ́","ΟΣ́Α","AΣ'","AΣ'B","A Σ","𐐀Σ","Σ𐐀","字Σ","ΣΣΣΣ."];
let chunk="",changed=0;
for(let i=0;i<=0x10ffff;i++){
  const c=String.fromCodePoint(i);
  if(c!==c.toLowerCase()){
    changed++;
    chunk+=c;
    if([...chunk].length===24){inputs.push(chunk);chunk="";}
  }
}
if(chunk) inputs.push(chunk);
assert.equal(changed,1460);
const expected=inputs.map(s=>s.toLowerCase());
const entry="preludes/unicode.lisp", read=path=>readFileSync(path,"utf8");
const doc=JSON.parse(run("./forma",["emit-core",entry],{maxBuffer:16<<20}));
const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
try{
  const files=doc.modules.map(({path})=>({path:`/${path}`,source:read(path)}));
  session.project({format:"forma-source/v1",entry:`/${entry}`,preludes:[],files});
  inputs.forEach((s,i)=>assert.equal(session.call("unicode-lower",[s]),expected[i],s));
}finally{session.dispose();}
const base=resolve("backends/effect/build");
mkdirSync(base,{recursive:true});
writeFileSync(`${base}/unicode.ts`,await moduleText(doc,true));
check([`${base}/unicode.ts`]);
const {unicode_lower}=await import(`${base}/unicode.ts`);
assert.deepEqual(inputs.map(unicode_lower),expected);
const cwd=resolve("build/unicode-host"), exe=`${cwd}/observe`;
mkdirSync(cwd,{recursive:true});
writeFileSync(`${cwd}/package.blood`,'Package {\n    name: "compiled"\n    version: "0.1.0"\n    entry: "compiled.main"\n}\n');
writeFileSync(`${cwd}/unicode.blood`,library(doc));
writeFileSync(`${cwd}/main.blood`,`namespace compiled
pub fn main() -> u8 needs { std.sys.Stdio } fails { std.sys.IoError } {
    let data = std.sys.Stdio.read_all_bytes(16777216)?
    let .Ok(text) = try data.to_str() else { return 1 }
    let attempt = try unicode.unicode_lower(text)
    if attempt is .Err(e) { std.sys.Stdio.eprintln(e.message); return 3 }
    if attempt is .Ok(value) { std.sys.Stdio.write_out(value)? }
    0
}`);
const compiler=process.env.BLOOD??"blood";
run(compiler.includes("/")?resolve(compiler):compiler,["build","-o",exe],{cwd,stdio:["ignore","inherit","inherit"]});
assert.deepEqual(inputs.map(input=>run(exe,{input,encoding:"utf8"})),expected);
console.log(`Unicode 16: all ${changed} changed scalars and 15 context probes passed on Wasm, Blood and Effect`);
