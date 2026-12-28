import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,chmodSync} from "node:fs";

const model="examples/contacts/model.lisp";
const query=name=>JSON.parse(execFileSync("./forma",["emit-json",model,`examples/contacts/${name}.lisp`],
  {input:"",timeout:10000}));
const moduleURL=path=>"data:text/javascript;base64,"+readFileSync(path,"base64");
const output="build/contacts.mjs";
const app={source:readFileSync(model,"utf8"),create:query("create"),find:query("find"),
  wasm:readFileSync("build/forma-session-v1.wasm","base64")};
writeFileSync(output,`#!/usr/bin/env node
import {createSession} from "${moduleURL("wasm/session.mjs")}";
import {prepareSqlService,prepareSqlMutation,invokeSqlTransaction} from "${moduleURL("sql/sqlite.mjs")}";
const app=${JSON.stringify(app)};
${readFileSync("examples/contacts/server.mjs.in","utf8")}`);
chmodSync(output,0o755);
console.log(output);
