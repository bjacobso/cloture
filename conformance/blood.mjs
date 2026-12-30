import {spawnSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {load} from "../bench/wasm.mjs";

const {version,cases}=JSON.parse(readFileSync(0,"utf8"));
const target=process.argv[2];
const unchecked=version==="forma-unchecked/v1";
if ((!unchecked && !["forma/2-draft.1","forma/2.0"].includes(version)) ||
    !["native","wasm"].includes(target)) throw Error("Unsupported version or target");
const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith("FORMA_")));
const wasm={};
if (target==="wasm") {
  const module=await WebAssembly.compile(readFileSync(new URL("../build/forma-api.wasm",import.meta.url)));
  for (const op of unchecked?["eval"]:["check","run","trace"]) wasm[op]=await load(module,op);
}
const diagnostics=[
  [/^arity mismatch:/,"arity"],[/^unknown (function|value) /,"unbound"],
  [/^(?:\S+ expects (?:integers|a Boolean|a vector|a record|a keyword)|expected (?:an integer index|a function))$/,"dynamic-type"],
  [/^expected a binding name/,"invalid-binding"],
  [/^(invalid instance pattern|unsupported instance target)/,"invalid-instance-pattern"],
  [/^(wrong macro arity|expected \d+ (form|macro) arguments?)/,"macro-arity"],[/^duplicate definition /,"duplicate-definition"],
  [/^(ambiguous|duplicate) instance /,"ambiguous-instance"],
  [/^unexpected field /,"mismatch"],
  [/^(invalid|nondecreasing) instance prerequisite\b/,"invalid-prerequisite"],
  [/^syntax error: /,"syntax-error"],[/^syntax-token requires/,"syntax-atom"],
  [/^syntax-site expects no arguments/,"syntax-site-arity"],
  [/^syntax expects a fixed/,"syntax-slot"],[/^unquote outside/,"unquote-outside"],
  [/^splice requires a containing/,"splice-context"],[/^invalid quotation arity/,"quote-arity"],
  [/^existential type escapes/,"existential-escape"],[/^computation failed: .*depth limit/,"computation-depth"],
  [/^no instance for /,"missing-instance"],[/^missing instance constraint /,"missing-constraint"],
  [/^impossible or duplicate indexed case /,"impossible-case"],
  [/^compute expects literal data/,"literal-required"],[/^forbidden computation /,"forbidden-computation"],
  [/^unclosed form/,"unclosed"],[/^unbound symbol/,"unbound"],[/^infinite type/,"infinite-type"],
  [/^missing field/,"missing-field"],[/^expected .*?, got /,"mismatch"],[/^missing case/,"missing-case"],
  [/^duplicate case/,"duplicate-case"],[/^unresolved effects/,"unresolved-effects"],
  [/^integer overflow/,"overflow"],[/^division by zero/,"division-by-zero"],[/^index out of bounds/,"bounds"]
];
const dir=mkdtempSync(join(tmpdir(),"forma-spec-"));
const path=join(dir,"input.lisp");
function invoke(op,source) {
  if (target==="wasm") return wasm[op](source);
  const p=spawnSync(fileURLToPath(new URL("../forma",import.meta.url)),op==="eval"?[path]:[op,path],{stdio:["ignore","pipe","pipe"],encoding:"utf8",timeout:5000,env});
  if (p.error || ![0,1].includes(p.status)) throw p.error??Error(`CLI failure ${p.signal??p.status}`);
  if (p.status) throw Error(p.stderr.trimEnd());
  return p.stdout.trimEnd();
}
function position(site) {
  const match=/^(.*):(\d+):(\d+)$/.exec(site);
  if (!match || match[1] !== (target==="native"?path:"input")) throw Error(`Unexpected trace site ${site}`);
  return [+match[2],+match[3]];
}
function frame({name,definition,invocation,arguments:args}) {
  return {name,definition:position(definition),invocation:position(invocation),arguments:args.map(position)};
}
function observe(source,trace) {
  if (target==="native") writeFileSync(path,source);
  let phase=unchecked?"run":"check";
  try {
    if (unchecked) return {value:invoke("eval",source)};
    const type=invoke("check",source).split("\n").at(-1);
    phase="run";
    const actual={type,value:invoke("run",source)};
    if (trace) actual.trace=JSON.parse(invoke("trace",source)).map(frame);
    return actual;
  } catch (error) {
    const [primary,...frames]=error.message.split("\n  expanded ");
    const located=primary.match(/^.*?:(\d+):(\d+): (.*)$/);
    const code=located && diagnostics.find(([pattern])=>pattern.test(located[3]))?.[1];
    if (!code) throw error;
    const actual={phase:code==="unclosed"?"read":phase,code,at:[Number(located[1]),Number(located[2])]};
    if (trace) actual.trace=frames.map(text=>frame(JSON.parse(text)));
    return actual;
  }
}
try {
  const results=cases.map(({id,source,trace})=>({id,actual:observe(source,trace)}));
  console.log(JSON.stringify({version,implementation:`Blood/${target}`,results}));
} finally { rmSync(dir,{recursive:true,force:true}); }
