import assert from "node:assert/strict";
import {spawnSync} from "../scripts/child.mjs";
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const dir=mkdtempSync(join(tmpdir(),"forma-descriptor-"));
const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith("FORMA_")));
const examples=join(dir,"examples");
const manifest=join(examples,"app.json");
const spec=JSON.parse(readFileSync("examples/descriptor-app.json","utf8"));
const legacy=JSON.parse(readFileSync("examples/http-app.json","utf8"));
const source=readFileSync("examples/users-api.lisp","utf8");
const root="(define UsersAPI [Lookup Update Adjust Echo])";
const replace=expr=>source.replace(root,`(define UsersAPI ${expr})`);
function emit(text=source,config=spec,limits={}) {
  writeFileSync(manifest,JSON.stringify(config));
  writeFileSync(join(examples,spec.descriptor.source),text);
  const result=spawnSync("./forma",["emit-app","--manifest",manifest],{
    env:{...env,...limits},encoding:"utf8",timeout:5000});
  if (result.error) throw result.error;
  assert.equal(result.signal,null);
  return result;
}
function success(...args) {
  const r=emit(...args);
  assert.equal(r.status,0,r.stderr);
  return r.stdout;
}
function rejects(pattern,...args) {
  const r=emit(...args);
  assert.equal(r.status,1,r.stderr);
  assert.equal(r.stdout,"");
  assert.match(r.stderr,pattern);
}
try {
  mkdirSync(examples);
  mkdirSync(join(dir,"preludes"));
  copyFileSync("preludes/operations.lisp",join(dir,"preludes/operations.lisp"));
  for (const file of [...spec.preludes,spec.program]) copyFileSync(join("examples",file),join(examples,file));
  const generated=success();
  // Startup charges include the manifest byte length. Pad to compare every
  // byte, including startup costs, without normalizing generated source.
  const padding=JSON.stringify(legacy).length-JSON.stringify(spec).length;
  writeFileSync(manifest,JSON.stringify(spec)+" ".repeat(padding));
  const padded=spawnSync("./forma",["emit-app","--manifest",manifest],{env,encoding:"utf8"});
  assert.equal(padded.status,0,padded.stderr);
  assert.ok(padded.stdout===success(source,legacy),"generated modules differ");
  assert.ok(!generated.includes("users-api.lisp") && !generated.includes("operations.lisp"));
  assert.ok(generated===success(`(define unused (quot 1 0))\n${source}\n(define ignored (run-effect (succeed 3)))`));
  const one=success(replace("[Lookup]"));
  assert.match(one,/users\.get/);
  assert.doesNotMatch(one,/users\.adjust|adjust_score/);
  assert.match(success(source.replace('"users.get"','(str "users." "read")')),/users\.read/);
  console.log("Identical generated Blood at equal manifest size; selection, computed methods and disconnected initializers passed");
  for (const key of ["http","rpc","mcp"]) rejects(/conflicts/,source,{...spec,[key]:[]});
  rejects(/missing descriptor binding/,source,{...spec,descriptor:{...spec.descriptor,binding:"MissingAPI"}});
  rejects(/invalid descriptor source/,source,{...spec,descriptor:{...spec.descriptor,source:"../x.lisp"}});
  rejects(/users-api\.lisp:\d+:\d+: unbound symbol internal/,source.replace("Lookup lookup","Lookup internal"));
  rejects(/expected a fixed-arity effect handler/,source.replace("Lookup lookup","Lookup status"));
  rejects(/unlisted descriptor handler/,source.replace("Lookup lookup","Lookup local").replace(
    "(endpoint Lookup","(define local [x] (succeed x))\n(endpoint Lookup"));
  rejects(/missing grant Users.save/,source,{...spec,entries:spec.entries.map(e=>e.name==="adjust"?{...e,grants:["Users.find"]}:e)});
  rejects(/expected .*EntryRef/,replace('[{:entry "lookup" :http [] :rpc [] :mcp []}]'));
  rejects(/empty descriptor/,replace("[]"));
  rejects(/users-api\.lisp:\d+:\d+: .*missing failure mapping/,source.replace("[missing]","[]"));
  rejects(/users-api\.lisp:\d+:\d+: .*overlapping HTTP route/,replace("[Lookup Lookup]"));
  rejects(/users-api\.lisp:\d+:\d+: duplicate RPC method/,source.replace("users.update","users.get"));
  rejects(/users-api\.lisp:\d+:\d+: duplicate MCP tool/,source.replace("update_user","get_user"));
  rejects(/users-api\.lisp:\d+:\d+: .*wrong MCP argument count/,source.replace('["text" "label"]','["text"]'));
  rejects(/effects forbidden.*run-effect/,replace("(run-effect (succeed [Lookup]))"));
  rejects(/effects forbidden.*run-effect/,source.replace(root,
    "(define choose [x] (if x [Lookup] (run-effect (succeed [Lookup]))))\n(define UsersAPI (choose true))"));
  rejects(/effect values forbidden/,replace("(let [ignored (lookup 1)] [Lookup])"));
  rejects(/effects forbidden.*run-effect/,source.replace(root,`
    (service Build (: read (-> Int (Effect Int))))
    (define UsersAPI
      (let [ignored (run-effect (provide {:Build.read (fn [n] (quot n 0))} (Build.read 1)))]
        [Lookup]))`));
  rejects(/output budget exhausted/,source.replace("Look up a user's score.","x".repeat(262144)));
  rejects(/execution step budget exhausted/,source,spec,{FORMA_ELAB_STEPS:"1"});
  rejects(/depth limit/,source.replace(root,"(define loop [n] (if (= n 0) [Lookup] (loop (- n 1))))\n(define UsersAPI (loop 999))"));
  rejects(/descriptor exceeds 256/,replace(`[${"Lookup ".repeat(86)}]`));
  console.log("Descriptor shape, authority, effect isolation, adapter conflicts, step, depth and binding limits passed");
} finally { rmSync(dir,{recursive:true,force:true}); }
