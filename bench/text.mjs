import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {mkdtempSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createSession} from "../wasm/session.mjs";

const entry = "examples/text.lisp";
const expected = `[${Array(38).fill("true").join(" ")}]`;
const run = (cmd, args) => execFileSync(cmd, args, {encoding:"utf8"}).trimEnd();
assert.equal(run("./forma", ["run",entry]), expected);
const session = await createSession(readFileSync("build/forma-session-v1.wasm"));
try {
  const files = [entry, "preludes/text.lisp"].map(path =>
    ({path:`/${path}`, source:readFileSync(path,"utf8")}));
  assert.equal(session.project({format:"forma-source/v1",entry:`/${entry}`,preludes:[],files}), expected);
} finally { session.dispose(); }
const dir = mkdtempSync(join(tmpdir(),"forma-text-"));
try {
  const exe = join(dir,"text");
  run("scripts/build-native",[exe,entry]);
  assert.equal(run(exe,[]),expected);
} finally { rmSync(dir,{recursive:true,force:true}); }
console.log("38 text checks passed on native, Wasm and standalone");
