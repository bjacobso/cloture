import assert from "node:assert/strict";
import {spawnSync} from "../scripts/child.mjs";
import {mkdtempSync,readFileSync,writeFileSync,rmSync,realpathSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

// Observe actual checker reuse, independently of transport-level skipping.
function snapshot(source,lib) {
  const files=[{path:"/app.lisp",source}];
  if (lib) files.push({path:"/lib.lisp",source:lib});
  return JSON.stringify({format:"forma-source/v1",entry:"/app.lisp",preludes:[],files});
}
const prefix="(define seed 1)\n(define inc [x] (+ x seed))\n";
const broken=prefix+"(define val (inc false))\n(define dependent val)\n(define second (if 2 1 0))\n(define ok (inc 21))";
const fixed=prefix+"(define val (inc 2))\n(define dependent val)\n(define second (if true 1 0))\n(define ok (inc 21))";
const imported='(import "./lib.lisp" [value])\n(define result value)';
const forward="(define first [n] (second n))\n(define second [n] ";
const requests=[
  snapshot(prefix+"(define val (inc 2))"),
  snapshot(broken),snapshot(fixed),snapshot(fixed.replace("seed 1","seed true")),
  snapshot(imported,"(export value) (define value 1)"),
  snapshot(imported,"(export value) (define value false)"),
  snapshot(forward+"(+ n 1))\n(define result (first 1))"),
  snapshot(forward+"true)\n(define result (first 1))"),
  snapshot("(define bad )\n(define invalid absent)\n(define good true)"),
  snapshot(Array.from({length:20},(_,i)=>`(define fail${i} unknown${i})`).join("\n"))
];
const worker=spawnSync("./forma",["editor"],{input:requests.join("\n")+"\n",encoding:"utf8",timeout:5000});
assert.equal(worker.status,0,worker.stderr);
const reports=worker.stdout.trim().split("\n").map(s=>JSON.parse(s));
const inferred=(i,key)=>reports[i].sites.find(s=>s.definition===key)?.typeText;
assert.deepEqual(reports.slice(0,4).map(r=>r.reused),[0,2,2,0]);
assert.equal(reports[1].errors.length,2);
assert.equal(inferred(1,"dependent"),undefined);
assert.equal(inferred(1,"ok"),"Int");
assert.equal(inferred(2,"dependent"),"Int");
assert.equal(inferred(3,"inc"),undefined);
assert.equal(inferred(4,"result"),"Int");
assert.equal(inferred(5,"result"),"Bool");
assert.equal(inferred(6,"result"),"Int");
assert.equal(inferred(7,"result"),"Bool");
assert.equal(reports[7].reused,0);
assert.equal(reports[8].errors.length,2);
assert.equal(inferred(8,"good"),"Bool");
assert.equal(reports[9].errors.length,16);
for (const i of [0,2,4,5,6,7]) {
  const cold=spawnSync("./forma",["project","inspect","-"],{input:requests[i],encoding:"utf8"});
  assert.equal(cold.status,0,cold.stderr);
  const sorted=sites=>sites.map(s=>JSON.stringify(s)).sort();
  assert.deepEqual(sorted(reports[i].sites),sorted(JSON.parse(cold.stdout)));
}
console.log("Blood editor: reused 2 declarations, invalidated changes and forward groups, recovered independent errors, matched 6 cold inspections");

const root=realpathSync(mkdtempSync(join(tmpdir(),"forma-lsp-")));
try {
  const app=join(root,"demo.lisp"), lib=join(root,"core.lisp");
  const uri=pathToFileURL(app).href, core=pathToFileURL(lib).href;
  const source=readFileSync("preludes/core.lisp","utf8");
  writeFileSync(lib,source);
  writeFileSync(join(root,"lib.lisp"),"(export twice) (define twice [x] (+ x x))");
  const valid='(import "./lib.lisp" [twice])\n(define answer (identity (twice 21)))';
  const invalid='(define bad (let [s "🌱"] (square false)))';
  writeFileSync(app,invalid);
  const cli=spawnSync("./forma",["check",lib,app],{encoding:"utf8"});
  assert.equal(cli.status,1);
  const frames=[];
  function send(method,params,id) {
    const body=JSON.stringify({jsonrpc:"2.0",method,params,id});
    frames.push(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
  }
  function open(uri,text) {send("textDocument/didOpen",{textDocument:{uri,version:1,text,languageId:"forma"}});}
  function edit(uri,text,version) {send("textDocument/didChange",{textDocument:{uri,version},contentChanges:[{text}]});}
  const at=word=>({textDocument:{uri},position:{line:1,character:valid.split("\n")[1].indexOf(word)}});
  send("initialize",{rootUri:pathToFileURL(root).href,initializationOptions:{preludes:["core.lisp"]}},1);
  send("initialized",{});
  open(uri,invalid);
  edit(uri,valid,2);
  send("textDocument/hover",at("identity"),2);
  send("textDocument/definition",at("identity"),3);
  send("textDocument/definition",at("twice"),4);
  send("textDocument/completion",at("identity"),5);
  send("textDocument/documentSymbol",{textDocument:{uri}},6);
  open(core,source.replace("(define identity [x] x)","(define identity [x] true)"));
  send("textDocument/hover",at("answer"),7);
  send("textDocument/didClose",{textDocument:{uri:core}});
  send("textDocument/hover",at("answer"),8);
  const rows=readFileSync("examples/row-constraints.lisp","utf8");
  edit(uri,rows,3);
  const line=rows.split("\n").findIndex(s=>s.startsWith("(define recover-chain "));
  send("textDocument/hover",{textDocument:{uri},position:{line,character:8}},10);
  send("textDocument/documentSymbol",{textDocument:{uri}},11);
  const signed=readFileSync("examples/recursive-signatures.lisp","utf8");
  edit(uri,signed,4);
  for (const [id,key] of [[12,"recover"],[13,"supply"]]) {
    const line=signed.split("\n").findIndex(s=>s.startsWith(`(define ${key} `));
    send("textDocument/hover",{textDocument:{uri},position:{line,character:8}},id);
  }
  const direct=readFileSync("examples/direct-effects.lisp","utf8");
  edit(uri,direct,5);
  const update=direct.split("\n").findIndex(s=>s.startsWith("(define update "));
  send("textDocument/hover",{textDocument:{uri},position:{line:update,character:8}},14);
  const other=pathToFileURL(join(root,"other.lisp")).href;
  open(other,"(define unrelated 0)");
  edit(other,"(define unrelated 1)",2);
  send("textDocument/didClose",{textDocument:{uri:other}});
  edit(uri,valid+"\n(define next (ident",6);
  send("textDocument/completion",{textDocument:{uri},position:{line:2,character:19}},15);
  send("textDocument/hover",at("answer"),16);
  edit(uri,'(define renamed true)\n(define next (ident',7);
  send("textDocument/completion",{textDocument:{uri},position:{line:1,character:19}},17);
  edit(uri,valid,8);
  edit(uri,'(define sample (let [s "🌱"] 41))\r\n(define next\r\n  (iden',9);
  send("textDocument/completion",{textDocument:{uri},position:{line:2,character:7}},18);
  const change=(line,start,end,text)=>({range:{start:{line,character:start},end:{line,character:end}},text});
  const col='(define sample (let [s "🌱"] '.length;
  send("textDocument/didChange",{textDocument:{uri,version:10},contentChanges:[
    change(0,col,col+2,"true"),change(2,7,7,"tity"),change(2,11,11," sample))")
  ]});
  send("textDocument/hover",{textDocument:{uri},position:{line:1,character:8}},19);
  edit(uri,broken,11);
  send("textDocument/completion",{textDocument:{uri},position:{line:5,character:1}},20);
  edit(uri,broken+"\n(define partial (inc",12);
  send("textDocument/hover",{textDocument:{uri},position:{line:5,character:8}},21);
  edit(uri,fixed,13);
  send("textDocument/hover",{textDocument:{uri},position:{line:3,character:8}},22);
  edit(uri,valid,14);
  const libUri=pathToFileURL(join(root,"lib.lisp")).href;
  open(libUri,"(export twice) (define twice [x] false)");
  send("textDocument/hover",at("answer"),23);
  send("textDocument/didClose",{textDocument:{uri:libUri}});
  send("textDocument/hover",at("answer"),24);
  const nested='(macro (inner x) `(+ ~x 1))\n(macro (outer y) `(inner ~y))\n(let [s "🌱"] (outer false))';
  edit(uri,nested,15);
  edit(uri,nested.replace("false","41"),16);
  send("textDocument/didClose",{textDocument:{uri}});
  send("shutdown",null,9);
  send("exit");
  const child=spawnSync(process.execPath,["scripts/forma-lsp.mjs"],{input:frames.join(""),timeout:10000});
  assert.equal(child.status,0,child.stderr.toString());
  const replies=new Map(), diagnostics=[], versions=[];
  let data=child.stdout;
  while (data.length) {
    const start=data.indexOf("\r\n\r\n")+4;
    const len=Number(/Content-Length: (\d+)/.exec(data.toString("ascii",0,start))[1]);
    const msg=JSON.parse(data.toString("utf8",start,start+len));
    data=data.subarray(start+len);
    if (msg.id!=null) replies.set(msg.id,msg.result);
    else if (msg.params.uri===uri) {
      diagnostics.push(msg.params.diagnostics);
      versions.push(msg.params.version);
    }
  }
  const [error]=diagnostics[0];
  assert.equal(error.message,cli.stderr.trim().replace(/^.*?:\d+:\d+: /,""));
  assert.equal(error.range.start.character,invalid.indexOf("false"));
  assert.equal(versions.filter(v=>v===5).length,1);
  assert.equal(replies.get(1).capabilities.textDocumentSync,2);
  assert.deepEqual(diagnostics.slice(1,versions.indexOf(11)).flat().map(d=>d.message),["unclosed form","unclosed form","unclosed form"]);
  const independent=diagnostics[versions.indexOf(11)];
  assert.deepEqual(independent.map(d=>d.range.start.line),[2,4]);
  assert.deepEqual(independent.map(d=>d.message),["expected Int, got Bool","expected Bool, got Int"]);
  assert.deepEqual(diagnostics[versions.indexOf(12)].map(d=>d.range.start.line).sort(),[2,4,6]);
  assert.deepEqual(diagnostics.slice(versions.indexOf(13),versions.indexOf(15)).flat(),[]);
  const [macroError]=diagnostics[versions.indexOf(15)];
  assert.equal(macroError.code,"general");
  assert.ok(macroError.data.primary.column>0);
  assert.ok(macroError.data.frames.length>0);
  assert.equal(macroError.message,"expected Int, got Bool");
  assert.equal(macroError.range.start.character,nested.split("\n")[2].indexOf("false"));
  assert.deepEqual(macroError.relatedInformation.map(d=>[d.message,d.location.range.start.line]),[
    ["outer defined here",1],["outer invoked here",2],["outer argument 1",2],
    ["inner defined here",0],["inner invoked here",1],["inner argument 1",2]
  ]);
  assert.equal(macroError.relatedInformation.at(-1).location.uri,uri);
  assert.deepEqual(diagnostics[versions.indexOf(16)],[]);
  assert.ok(replies.get(20).some(item=>item.label==="ok" && item.detail==="Int"));
  assert.ok(!replies.get(20).some(item=>["val","dependent","second"].includes(item.label)));
  assert.equal(replies.get(21).contents.value,"Int");
  assert.equal(replies.get(22).contents.value,"Int");
  assert.equal(replies.get(23).contents.value,"Bool");
  assert.equal(replies.get(24).contents.value,"Int");
  assert.ok(replies.get(18).some(item=>item.label==="sample" && item.detail==="Int"));
  assert.equal(replies.get(19).contents.value,"Bool");
  assert.deepEqual(diagnostics[versions.indexOf(8)],[]);
  assert.ok(replies.get(15).some(item=>item.label==="answer" && item.detail==="Int"));
  assert.equal(replies.get(16).contents.value,"Int");
  assert.ok(replies.get(17).some(item=>item.label==="renamed" && item.detail==="Bool"));
  assert.ok(!replies.get(17).some(item=>item.label==="answer"));
  assert.equal(replies.get(2).contents.value,"(-> Int Int)");
  assert.equal(replies.get(3).uri,core);
  assert.equal(replies.get(4).uri,pathToFileURL(join(root,"lib.lisp")).href);
  assert.ok(replies.get(5).some(item=>item.label==="compose"));
  assert.equal(replies.get(6)[0].name,"answer");
  assert.equal(replies.get(7).contents.value,"Bool");
  assert.equal(replies.get(8).contents.value,"Int");
  assert.equal(replies.get(9),null);
  assert.match(replies.get(10).contents.value,/^\(has Missing a c\) => /);
  assert.equal(replies.get(11).find(s=>s.name==="recover-chain").kind,12);
  for (const id of [12,13]) {
    assert.match(replies.get(id).contents.value,/^\(has Missing a c\) \(has Store.read b d\) => /);
  }
  assert.equal(replies.get(14).contents.value,"(-> Int Bool (Effect Int [Missing] [Store.read Store.write]))");
  console.log("LSP: incremental UTF-16 edits, dependency invalidation, incomplete forms, diagnostics, hover, definitions, symbols and completions passed");
} finally { rmSync(root,{recursive:true,force:true}); }
