import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {readFileSync} from "node:fs";
import {createSession} from "../wasm/session.mjs";

const source = "examples/lending-explore.lisp";
const cli = op => execFileSync("./forma",[op,source],{encoding:"utf8"}).trim();
const {value} = JSON.parse(cli("emit-json"));
const account = {borrowed:4, today:0, overdue:false};
assert.deepEqual(value, {
  bounds:{borrowed:[0,1,2,3,4,5,6], today:[0,1,100], overdue:[false,true]},
  checked:42, changed:3, minimal:[{account,
    before:{reason:"approved",due:21}, after:{reason:"limit",due:0}}]
});
const bundle = {
  format:"forma-source/v1", entry:`/${source}`, preludes:[],
  files:[source,"preludes/lending.lisp","preludes/sequence.lisp","preludes/explore.lisp"].map(path =>
    ({path:`/${path}`,source:readFileSync(path,"utf8")}))
};
const session = await createSession(readFileSync("build/forma-session-v1.wasm"));
try {
  assert.equal(session.project(bundle),cli("run"));
  const [witness] = value.minimal;
  assert.deepEqual(session.call("compare-loan",[witness.account]),witness);
  // Check the entire finite domain in a different order from the generator.
  const differences = [];
  for (const overdue of value.bounds.overdue)
    for (const today of value.bounds.today)
      for (const borrowed of value.bounds.borrowed) {
        const input = {borrowed,today,overdue};
        const {before,after} = session.call("compare-loan",[input]);
        if (before.reason !== after.reason || before.due !== after.due) differences.push(input);
      }
  assert.deepEqual(differences, [0,1,100].map(today => ({...account,today})));
  console.log("Lending: 3/42 changed, replayed", JSON.stringify(witness));
} finally { session.dispose(); }
