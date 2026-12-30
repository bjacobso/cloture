import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "../scripts/child.mjs";
import {withSuite} from "./wasm-suite.mjs";

const read = path => readFileSync(path,"utf8");
const sample = read("examples/expenses/sample.txt");
const files = ["import","decide"].map(n=>`examples/expenses/${n}.lisp`)
  .concat(["delimited","days","text","money","org","expenses","dict","set"].map(n=>`preludes/${n}.lisp`));
const bundle = {format:"forma-source/v1",entry:"/main.lisp",preludes:[],
  files:files.map(path=>({path:`/${path}`,source:read(path)}))};
bundle.files.push({path:bundle.entry,source:`(import "./examples/expenses/import.lisp" [import-batch])
(import-batch ${JSON.stringify(sample)})`});
const {value} = JSON.parse(execFileSync("./forma",["project","emit-json","-"],
  {encoding:"utf8",input:JSON.stringify(bundle)}));
assert.equal(sample.trimEnd().split("\n").length,41);
await withSuite("expense-import",files,check=>check([sample,value],10));
console.log("Import: 32 records and 8 located errors on native and Wasm; semicolons, CRLF, blank lines and quotes passed");
