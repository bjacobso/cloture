import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createSession} from "../wasm/session.mjs";

const read = path => readFileSync(path,"utf8");
const sample = read("examples/expenses/sample.txt");
const files = ["import","decide"].map(n=>`examples/expenses/${n}.lisp`)
  .concat(["delimited","days","text","money","org","expenses","dict","set"].map(n=>`preludes/${n}.lisp`));
const bundle = {format:"forma-source/v1",entry:"/main.lisp",preludes:[],
  files:files.map(path=>({path:`/${path}`,source:read(path)}))};
const entry = `(import "./examples/expenses/import.lisp" [import-batch])
(import "./preludes/delimited.lisp" [read-table])
(define ingest [s] (import-batch s))
(define pairs [s] (read-table s ";" ["left" "right"]))`;
bundle.files.push({path:bundle.entry,source:entry+`\n(ingest ${JSON.stringify(sample)})`});
const {value} = JSON.parse(execFileSync("./forma",["project","emit-json","-"],
  {encoding:"utf8",input:JSON.stringify(bundle)}));
assert.equal(sample.trimEnd().split("\n").length,41);
assert.equal(value.records.length,32);
assert.deepEqual(value.errors,[
  [4,11,"invalid-date"],[10,22,"invalid-amount"],[14,1,"missing-person"],
  [18,28,"invalid-receipt"],[22,33,"unclosed-quote"],[26,32,"missing-field"],
  [30,38,"extra-field"],[40,37,"after-quote"]
].map(([line,column,reason])=>({line,column,reason})));
assert.equal(value.records[1].project,"Rail, west");
assert.equal(value.records[3].cents,123450);
assert.equal(value.records[5].project,'Team "A"');
assert.equal(value.records.at(-1).cents,2750);
const session = await createSession(readFileSync("build/forma-session-v1.wasm"));
try {
  bundle.files.at(-1).source = entry;
  session.project(bundle);
  assert.deepEqual(session.call("ingest",[sample]),value);
  assert.deepEqual(session.call("ingest",["\r\n\n"]),{records:[],errors:[]});
  const rows = session.call("pairs",['\r\nleft;right\r\n\r\n"🧾;x";"a""b"\r\né;"z"x\nok;\n']);
  assert.deepEqual(rows,[
    {line:4,column:1,error:"",fields:[{column:1,text:"🧾;x"},{column:7,text:'a"b'}]},
    {line:5,column:6,error:"after-quote",fields:[]},
    {line:6,column:1,error:"",fields:[{column:1,text:"ok"},{column:4,text:""}]}
  ]);
  const bad = session.call("pairs",['bad;header\na;b"c\n']);
  assert.deepEqual(bad.map(r=>[r.line,r.column,r.error]),[[1,1,"invalid-header"],[2,4,"unexpected-quote"]]);
  console.log("Import: 32 records and 8 located errors on native and Wasm; semicolons, CRLF, blank lines and quotes passed");
} finally { session.dispose(); }
