import {execFileSync} from "node:child_process";
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {library} from "../backends/blood/library.mjs";
import {generate} from "../backends/effect/generate.ts";
import {check} from "../backends/effect/verify.mjs";
import {resolveReference} from "./test-references.mjs";

const compiler=process.env.BLOOD??"blood";
const blood=compiler.includes("/")?resolve(compiler):compiler;
const fields=["suite","name","site","passed","expected","actual","reference"];
function run(cmd,args,opts={}) {
  return execFileSync(cmd,args,{encoding:"utf8",maxBuffer:32<<20,timeout:300000,
    env:{...process.env,FORMA_OUTPUT_BYTES:"16777216",GIT_TERMINAL_PROMPT:"0"},
    stdio:["ignore","pipe","pipe"],...opts});
}
function validate(rows,label) {
  if(!Array.isArray(rows)||!rows.length) throw Error(`${label}: no expectations`);
  for(const r of rows) {
    if(!r||fields.some(k=>typeof r[k] !== (k==="passed"?"boolean":"string")))
      throw Error(`${label}: malformed result ${JSON.stringify(r)}`);
  }
  return rows;
}
// Blood's observation API returns Forma display text. Read it as inert syntax.
function decode(text) {
  const roots=JSON.parse(run("./forma",["read-json","Blood"],{input:text,stdio:"pipe"}));
  if(roots.length!==1||roots[0].text!=="[") throw Error("Blood: expected result vector");
  return roots[0].items.map(({items})=>{
    const row=Object.create(null);
    for(let i=0;i<items.length;i+=2) {
      const v=items[i+1];
      row[items[i].text.slice(1)]=v.string??({true:true,false:false})[v.text];
    }
    return row;
  });
}
function compare(target,expected,actual,file) {
  for(let i=0;i<Math.max(expected.length,actual.length);i++) {
    const a=expected[i], b=actual[i], row=a??b;
    const key=fields.find(k=>a?.[k]!==b?.[k]);
    if(key) throw Error(`${file}: ${target} disagreement at ${row.site} ${row.suite} / ${row.name} (${key}): interpreter ${JSON.stringify(a?.[key])}, ${target} ${JSON.stringify(b?.[key])}`);
  }
}
export async function test(args,transform=source=>source) {
  const files=[], selectors={};
  let registry={};
  const used=new Map();
  for(let i=0;i<args.length;i++) {
    const arg=args[i];
    if(arg==="--references") {
      if(++i===args.length) throw Error("--references requires a module");
      registry=(await import(pathToFileURL(resolve(args[i])))).default;
    } else if(arg==="--suite"||arg==="--test") {
      if(++i===args.length) throw Error(`${arg} requires a name`);
      selectors[arg==="--suite"?"suite":"name"]=args[i];
    } else if(arg.startsWith("--")) throw Error(`unknown test option ${arg}`);
    else files.push(arg);
  }
  if(!files.length) throw Error("usage: node scripts/test.mjs [--suite NAME] [--test NAME] FILE ...");
  const base=resolve("backends/effect/build");
  mkdirSync(base,{recursive:true});
  const dir=mkdtempSync(`${base}/tests-`), cwd=`${dir}/compiled`;
  try {
    console.error(`Preparing ${files.length} suite files`);
    run(blood,["new",cwd,"--name","compiled"],{timeout:30000});
    const modules=[], references=[];
    let main="namespace compiled\npub fn main() -> u8 needs { std.sys.Stdio } fails { std.sys.IoError } {\n";
    for(const [i,file] of files.entries()) {
      references.push(validate(JSON.parse(run("./forma",["emit-json",file])).value,file));
      const doc=JSON.parse(run("./forma",["emit-core",file]));
      const path=`${dir}/suite${i}.ts`;
      writeFileSync(path,transform(generate(doc,"suite"),file));
      modules.push(path);
      // Use distinct namespaces even when two files have the same basename.
      doc.modules.at(-1).path=`suite${i}.lisp`;
      writeFileSync(`${cwd}/suite${i}.blood`,library(doc,{},true));
      main+=`let attempt${i} = try suite${i}.observe()
if attempt${i} is .Err(e) { std.sys.Stdio.eprintln(e.message); return 1 }
if attempt${i} is .Ok(r) { std.sys.Stdio.write_out(std.json.encode(r))?; std.sys.Stdio.write_out("\\n")? }
`;
    }
    console.error("Checking generated Effect modules");
    check(modules);
    writeFileSync(`${cwd}/main.blood`,main+"0\n}\n");
    console.error("Building Blood suite host");
    run(blood,["build","--opt","0","-o",`${dir}/host`],{cwd,timeout:900000});
    console.error("Running compiled suites");
    const outputs=run(`${dir}/host`,[]).trimEnd().split("\n");
    if(outputs.length!==files.length) throw Error("Blood: missing or extra suite output");
    const selected=[];
    for(const [i,file] of files.entries()) {
      const reference=references[i];
      const effect=(await import(pathToFileURL(modules[i]))).result;
      compare("Blood",reference,validate(decode(JSON.parse(outputs[i])),`Blood ${file}`),file);
      compare("Effect",reference,validate(effect,`Effect ${file}`),file);
      // All three requests agree byte for byte. Call a live reference only once.
      const resolved=reference.map(row=>resolveReference(row,registry,used));
      selected.push(...resolved.filter(r=>Object.entries(selectors).every(([k,v])=>r[k]===v)));
    }
    if(!selected.length) throw Error("no matching expectations");
    const failures=selected.filter(r=>!r.passed);
    for(const [key,kind] of used) console.log(`Reference ${key}: ${kind}`);
    for(const target of ["Interpreter","Blood","Effect"])
      console.log(`${target}: ${selected.length} checked, ${failures.length} failed`);
    if(failures.length) throw Error(failures.map(r=>`${r.site}: FAIL ${r.suite} / ${r.name}: expected ${JSON.stringify(r.expected)}, actual ${JSON.stringify(r.actual)}`).join("\n"));
  } finally { rmSync(dir,{recursive:true,force:true}); }
}
if(import.meta.main) {
  try { await test(process.argv.slice(2)); }
  catch(e) { console.error(e.message); process.exitCode=1; }
}
