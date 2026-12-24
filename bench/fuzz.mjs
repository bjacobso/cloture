import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {isDeepStrictEqual, parseArgs} from "node:util";
import {load} from "./wasm.mjs";
import {features, generate, random, rules, smaller} from "./programs.mjs";
import {compiled} from "./standalone.mjs";
import {model} from "./core-model.mjs";

const {values} = parseArgs({options:{
  seed:{type:"string",default:"1"}, count:{type:"string"}, standalone:{type:"boolean"},
  size:{type:"string",default:"8"}, plant:{type:"boolean"}, feature:{type:"string"}, model:{type:"boolean"}
}});
if (values.feature !== undefined && !Object.hasOwn(features,values.feature)) throw Error("Unknown feature");
if (values.model && (values.feature || values.standalone)) throw Error("Model uses the base EV-4 suite");
const selected = values.feature !== undefined ? features[values.feature] :
  values.standalone ? [...new Set([...rules,...Object.values(features).flat()])] : rules;
const seed = Number(values.seed), count = Number(values.count ?? (values.standalone ? selected.length : 10000)), size = Number(values.size);
if ((seed >>> 0) !== seed || !Number.isSafeInteger(count) || count < 1 ||
    !Number.isInteger(size) || size < 1 || size > 32) throw Error("Expected uint32 seed, positive count and size 1–32");
const rand = random(seed), hash = createHash("sha256");
const module = await WebAssembly.compile(readFileSync("build/forma-api.wasm"));
const [check,run,evaluate] = await Promise.all(["check","run","eval"].map(op => load(module,op)));
const path = "conformance/reference.py";
// Mutate a private copy of the actual arithmetic evaluator.
const reference = readFileSync(path,"utf8");
const mutant = reference.replace('"+": a+b,','"+": a+b+1,');
if (values.plant && mutant === reference) throw Error("Mutation site missing");
function python(args, input) {
  const p = spawnSync("python3",args,{input:JSON.stringify(input),encoding:"utf8",maxBuffer:16<<20});
  if (p.status !== 0) throw p.error ?? Error(p.stderr || p.signal);
  return JSON.parse(p.stdout);
}
function observe(fn) {
  try { return fn(); } catch (e) { return {error:e.message}; }
}
function compare(trees) {
  const sources = trees.map(t => t.source);
  const native = python(["bench/fuzz-native.py"],sources);
  const {results} = python(values.plant ? ["-c",mutant] : [path], {
    version:"forma/2-draft.1", cases:sources.map((source,i) => ({id:String(i),source}))
  });
  if (native.length !== trees.length || results.length !== trees.length) throw Error("Missing batch observations");
  return sources.map((source,i) => {
    if (results[i].id !== String(i)) throw Error("Incorrect case ID");
    const wasm = observe(() => ({type:check(source).split("\n").at(-1),value:run(source)}));
    const dynamic = observe(() => evaluate(source));
    const py = results[i].actual;
    const mismatch = [];
    if (native[i].type !== "Int" || typeof native[i].value !== "string") mismatch.push("native");
    if (!isDeepStrictEqual(native[i],wasm)) mismatch.push("wasm");
    if (!isDeepStrictEqual(native[i],py)) mismatch.push("python");
    if (native[i].value !== dynamic) mismatch.push("dynamic");
    let standalone;
    if (values.standalone) {
      try { standalone = compiled(source); }
      catch (error) {
        console.error({source,diagnostic:error.stderr?.toString()});
        throw error;
      }
      if (standalone !== native[i].value) mismatch.push("standalone");
    }
    const core=values.model ? observe(()=>model(source)) : undefined;
    if (values.model && !isDeepStrictEqual(native[i],core)) mismatch.push("model");
    return {mismatch:mismatch.join(","),native:native[i],wasm,python:py,dynamic,standalone,core};
  });
}

function shrink(tree,result) {
  while (true) {
    const candidates = [...smaller(tree)].filter(t => t.source.length < tree.source.length)
      .sort((a,b) => a.source.length-b.source.length);
    if (!candidates.length) break;
    const observations = compare(candidates);
    const i = observations.findIndex(o => o.mismatch === result.mismatch);
    if (i < 0) break;
    tree = candidates[i];
    result = observations[i];
  }
  return {source:tree.source,...result};
}

for (let start=0; start<count; start+=250) {
  const batch = Array.from({length:Math.min(250,count-start)},(_,i) =>
    generate(rand,selected[(start+i)%selected.length],size,values));
  for (const t of batch) hash.update(t.source).update("\0");
  const results = compare(batch);
  const i = results.findIndex(o => o.mismatch);
  if (i < 0) continue;
  const example = shrink(batch[i],results[i]);
  const forms = s => s.split("(").length-1;
  console.log(JSON.stringify({seed,index:start+i,originalForms:forms(batch[i].source),minimalForms:forms(example.source),...example}));
  if (values.plant && example.mismatch === "python" && example.python.type === "Int" &&
      forms(example.source) < 10 && forms(example.source) < forms(batch[i].source)) process.exit(0);
  process.exit(1);
}
if (values.plant) throw Error("Planted bug escaped detection");
if (values.standalone) console.log(`Standalone: ${selected.slice(0,count).join(", ")}; unsupported operation: quot`);
console.log(`${count} programs agreed; seed ${seed}, size ${size}, SHA-256 ${hash.digest("hex")}`);
