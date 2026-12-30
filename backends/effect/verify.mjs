import {execFileSync,spawnSync} from "../../scripts/child.mjs";
import {mkdtempSync,readFileSync,rmSync,writeFileSync,mkdirSync} from "node:fs";
import {fileURLToPath,pathToFileURL} from "node:url";
import {join} from "node:path";
import assert from "node:assert/strict";
import ts from "typescript";
import {Effect, Option} from "effect";
import {generate,moduleText} from "./generate.ts";

const base=fileURLToPath(new URL(".",import.meta.url));
process.chdir(join(base,"../.."));
const fixtures=JSON.parse(readFileSync("conformance/cases.json")).cases;
const selected=`D2.text-empty D2.text-scalars N1.leading-zero D1.order E2.payload T2.alias
T4.nullary T4.selected E1.empty A1.explicit-none B2.compatible N1.endpoints T3.present
R1.comment R1.string B1.lexical B1.shadow B1.sequential B1.recursion B2.branch N1.exact
N1.truncate D2.map D2.fork T2.signature A1.required A1.explicit A1.omitted A1.wrapped
T3.optional T3.nullable T4.payload T3.false E1.inert E1.provide E2.await E2.release-order
E2.body-first E2.recover E2.resource D1.immutable D1.snapshots`.split(/\s+/);
export function show(v){
  if(typeof v==="function") return "#<function>";
  if(v===null) return "nil";
  if(Effect.isEffect(v)) return "#<effect>";
  if(Option.isOption(v)) return Option.isNone(v)?"(None)":`(Some ${show(v.value)})`;
  if(typeof v==="string") return JSON.stringify(v);
  if(Array.isArray(v)) return `[${v.map(show).join(" ")}]`;
  if(typeof v==="object") return `{${Object.entries(v).map(([k,x])=>`:${k} ${show(x)}`).join(" ")}}`;
  return String(v);
}
export function check(files){
  const program=ts.createProgram(files,{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.NodeNext,
    strict:true,exactOptionalPropertyTypes:true,skipLibCheck:true,noEmit:true,
    typeRoots:[join(base,"node_modules/@types")],types:["node"]});
  const diagnostics=ts.getPreEmitDiagnostics(program);
  if(diagnostics.length) throw Error(ts.formatDiagnostics(diagnostics.slice(0,10),{
    getCanonicalFileName:x=>x,getCurrentDirectory:process.cwd,getNewLine:()=>"\n"}));
  const checker=program.getTypeChecker();
  for(const path of files){
    const file=program.getSourceFile(path);
    assert.doesNotMatch(file.text,/@ts-/);
    function visit(n){
      if(n.parent&&ts.isImportDeclaration(n.parent)&&n.parent.moduleSpecifier===n) return;
      if([ts.SyntaxKind.AnyKeyword,ts.SyntaxKind.UnknownKeyword].includes(n.kind)||
          ts.isAsExpression(n)||ts.isTypeAssertionExpression(n)||ts.isNonNullExpression(n)||
          (ts.isExpressionNode(n)&&!ts.isPartOfTypeNode(n)&&(checker.getTypeAtLocation(n).flags&ts.TypeFlags.Any)))
        throw Error(`${path}: escape ${n.getText(file).slice(0,120)}`);
      ts.forEachChild(n,visit);
    }
    visit(file);
  }
}
if(import.meta.main){
const dir=mkdtempSync("build/effect-"), file=`${dir}/input.lisp`, outputs=new Map();
const run=(cmd,path)=>execFileSync("./forma",[cmd,path],{encoding:"utf8"}).trimEnd();
const core=path=>JSON.parse(execFileSync("./forma",["emit-core",path],{
  maxBuffer:16<<20,env:{...process.env,FORMA_OUTPUT_BYTES:"16777216"}}));
async function golden(id,path,expected){
  const code=await moduleText(core(path));
  const value=run("run",path);
  if(expected!==undefined) assert.equal(value,expected,id);
  const out=join(base,"golden",`${id}.ts`);
  if(process.argv.includes("--write")) writeFileSync(out,code);
  assert.equal(readFileSync(out,"utf8"),code,id);
  outputs.set(out,value);
}
try{
  mkdirSync(join(base,"golden"),{recursive:true});
  for(const id of selected){
    const c=fixtures.find(c=>c.id===id);
    writeFileSync(file,c.source);
    await golden(id,file,c.expect.value);
  }
  await golden("handle","examples/direct-effects.lisp");
  writeFileSync(file,"(error Oops Int) (with-resource [x (succeed 1) (fail (Oops 2))] (succeed x))");
  await golden("failed-release",file,"#<effect>");
  writeFileSync(file,"(error Oops Int) (fail (Oops 7))");
  await golden("failed-action",file,"#<effect>");
  for(const id of ["T5.family","R1.syntax","T8.packed"]){
    writeFileSync(file,fixtures.find(c=>c.id===id).source);
    const doc=core(file);
    assert.throws(()=>generate(doc),/input\.lisp:\d+:\d+: unsupported Effect target/);
  }
  for(const c of fixtures.filter(c=>c.expect.phase&&/^E[12]\./.test(c.id))){
    writeFileSync(file,c.source);
    const result=spawnSync("./forma",["emit-core",file],{encoding:"utf8"});
    assert.equal(result.status,1,c.id);
    assert.equal(result.stdout,"");
    assert.match(result.stderr,/input\.lisp:\d+:\d+/);
    assert.equal(result.stderr,spawnSync("./forma",["run",file],{encoding:"utf8"}).stderr);
  }
  execFileSync(join(base,"node_modules/.bin/tsc"),["-p",base],{stdio:"inherit"});
  check([...outputs.keys()]);
  const jsonDir=mkdtempSync(join(base,"json-"));
  try{
    const path=join(jsonDir,"json.ts");
    writeFileSync(path,await moduleText(core("preludes/json.lisp")));
    writeFileSync(file,`(export both)
      (define pick [x] x.value)
      (define both [n] [(pick {:value (+ n 1) :extra false})
                        (if (pick {:kind "b" :value true}) n 0)])`);
    const multi=join(jsonDir,"multi.ts");
    writeFileSync(multi,await moduleText(core(file),true));
    writeFileSync(file,"(export id) (define id [x] x)");
    assert.throws(()=>generate(core(file),true),/input\.lisp:1:\d+: unsupported Effect target: type var/);
    writeFileSync(file,'(str "value:" (str -42 true))');
    const scalarPath=join(jsonDir,"string.ts");
    writeFileSync(scalarPath,await moduleText(core(file)));
    const tree=join(jsonDir,"tree.ts");
    writeFileSync(file,`(type Tree (Tagged Empty (Leaf Int) (Branch (Vector {:key String :child Tree}))))
      (define tree [(Branch [{:key "x" :child (Leaf 7)} {:key "y" :child (Empty)}])])
      [(= tree [(Branch [{:child (Leaf 7) :key "x"} {:key "y" :child (Empty)}])])
       (= tree [(Branch [{:key "x" :child (Leaf 8)} {:key "y" :child (Empty)}])])
       (= (Some tree) (Some tree))
       (= [(Leaf 1) (Empty)] [(Empty) (Leaf 1)])]`);
    writeFileSync(tree,await moduleText(core(file)));
    assert.equal(run("run",file),"[true false true false]");
    writeFileSync(file,`(import "../../preludes/json.lisp" [JArray JObject JString json-print])
      (export wrap)
      (define wrap [s] (json-print (JObject [{:key "items" :value (JArray [(JString s)])}])))`);
    const imported=join(jsonDir,"imported.ts");
    writeFileSync(imported,await moduleText(core(file),true));
    const vectors=join(jsonDir,"vectors.ts");
    writeFileSync(file,`(export merge)
      (type Item (Tagged Empty (Named String)))
      (signature merge (-> (Vector Item) (Vector Item) (Vector Item)))
      (define merge [a b] (concat a (concat [] b)))`);
    writeFileSync(vectors,await moduleText(core(file),true));
    const concat=join(jsonDir,"concat.ts");
    writeFileSync(file,`(let [append concat] (append (concat [1] [2 2]) [3]))`);
    writeFileSync(concat,await moduleText(core(file)));
    check([path,scalarPath,multi,tree,imported,vectors,concat]);
    assert.equal(show((await import(pathToFileURL(concat))).result),run("run",file));
    const {merge}=await import(pathToFileURL(vectors));
    const left=Object.freeze([{_tag:"Empty"}]),right=Object.freeze([{_tag:"Named",p0:"λ"}]);
    assert.deepEqual(merge(left,right),[...left,...right]);
    assert.deepEqual(merge([],right),right);
    assert.deepEqual(merge(left,[]),left);
    assert.equal((await import(pathToFileURL(imported))).wrap("λ\n"),JSON.stringify({items:["λ\n"]}));
    assert.deepEqual((await import(pathToFileURL(tree))).result,[true,false,true,false]);
    writeFileSync(file,"(define f [x] (+ x 1)) (= [f] [f])");
    assert.throws(()=>generate(core(file)),/input\.lisp:1:\d+: unsupported Effect target: structural equality/);
    writeFileSync(file,'(str "value:" (str -42 true))');
    assert.deepEqual((await import(pathToFileURL(multi))).both(3n),[4n,3n]);
    assert.equal(JSON.stringify((await import(pathToFileURL(scalarPath))).result),run("run",file));
    writeFileSync(file,'(str "value:" [1 2])');
    assert.throws(()=>generate(core(file)),/input\.lisp:1:1: unsupported Effect target: str operand/);
    const {json_at,json_update,json_print,json_canonical,json_indented,json_parse}=await import(pathToFileURL(path));
    const nil={_tag:"JNull"}, flag={_tag:"JBool",p0:true};
    const number={_tag:"JNumber",p0:"9007199254740993"};
    const root={_tag:"JObject",p0:[{key:"π",value:{_tag:"JArray",p0:[nil,number]}}]};
    const key={_tag:"Key",p0:"π"}, index=p0=>({_tag:"Index",p0});
    const steps=[key,index(1n)];
    const changed=Option.getOrThrow(json_update(root,steps,flag));
    const checks=[json_at(changed,steps),json_at(root,steps),json_at(root,[key,index(0n)]),
      json_at(root,[key,index(-1n)]),json_update(root,[{_tag:"Key",p0:"absent"}],nil),
      json_at(root,[]),json_update(root,[],nil)];
    assert.deepEqual(checks,[Option.some(flag),Option.some(number),Option.some(nil),
      Option.none(),Option.none(),Option.some(root),Option.some(nil)]);
    assert.equal(run("run","examples/json-paths.lisp"),"[true true true true true true true]");
    assert.equal(run("run","examples/json-print.lisp"),"[true true true true]");
    const text=Array.from({length:32},(_,i)=>String.fromCodePoint(i)).join("")+'"\\/';
    const pair={_tag:"JObject",p0:[...root.p0,{key:"a",value:{_tag:"JString",p0:text}}]};
    const token="9007199254740993";
    const expected=(v,indent)=>JSON.stringify(v,null,indent).replace(`"${token}"`,token);
    assert.equal(json_print(pair),expected({"π":[null,token],a:text}));
    assert.equal(json_canonical(pair),expected({a:text,"π":[null,token]}));
    assert.equal(json_indented(pair),expected({a:text,"π":[null,token]},2));
    assert.equal(run("run","examples/json-parse.lisp"),`[${Array(19).fill("true").join(" ")}]`);
    for(const sign of ["","-","+"]) for(const digits of ["","0","1","01","10"])
      for(const fraction of ["",".",".1",".00"]) for(const exp of ["","E","e+","E-1","e02","e.1"]){
        const source=sign+digits+fraction+exp;
        let valid=true;
        try{JSON.parse(source);}catch{valid=false;}
        const result=json_parse(source);
        assert.equal(result._tag==="JsonOk",valid,source);
        if(valid) assert.equal(json_print(result.p0),source);
      }
    assert.deepEqual(json_parse(json_print(pair)),{_tag:"JsonOk",p0:pair});
    for(const [source,line,column] of [['["🙂",\r\n  ]',2,3],['"\\ud800"',1,8],['01',1,2],
      ['1e-',1,4],['{"a":0,"\\u0061":2}',1,8],['{"a":}',1,6],['[1,]',1,4],['true x',1,6]]){
      const e=json_parse(source);
      assert.deepEqual([e._tag,e.p0,e.p1],["JsonError",BigInt(line),BigInt(column)],source);
      assert.ok(e.p2.length);
    }
  }finally{rmSync(jsonDir,{recursive:true,force:true});}
  const mutant=join(base,"build","escape.ts");
  mkdirSync(join(base,"build"),{recursive:true});
  try{
    for(const source of ["export const a = 1 as const;","export const a = JSON.parse('1');",
      "export type A = unknown;","export type A = any;","export const a = (1)!;","// @ts-ignore\nexport const a=1;"]){
      writeFileSync(mutant,source);
      assert.throws(()=>check([mutant]),/escape|not match/);
    }
  }finally{rmSync(mutant,{force:true});}
  for(const [path,expected] of outputs){
    const {result}=await import(pathToFileURL(path));
    assert.equal(show(result),expected,path);
    if(path.endsWith("failed-action.ts")||path.endsWith("failed-release.ts")){
      const failure=Effect.runSync(Effect.flip(result));
      assert.equal(failure._tag,"Oops");
      assert.equal(failure.value,path.endsWith("failed-action.ts")?7n:2n);
    }
  }
  console.log(`${outputs.size} exact Effect goldens, strict tsc, escape scan, runtime values and located rejections passed`);
}finally{rmSync(dir,{recursive:true,force:true});}
}
