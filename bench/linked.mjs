import assert from "node:assert/strict";
import {execFileSync, spawnSync} from "../scripts/child.mjs";
import {mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const dir = mkdtempSync(join(tmpdir(), "forma-linked-"));
const single = join(dir, "host");
const multi = join(dir, "manifest");
const scoped = join(dir, "scoped");
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("FORMA_")));
function run(mode, scenario, limits) {
  // The compiled path runs outside the source tree.
  const [entry, input] = Array.isArray(scenario) ? scenario : ["update", scenario];
  const manifest = Array.isArray(scenario);
  const result = spawnSync(entry === "scoped" ? scoped : manifest ? multi : single, [mode, entry, input, manifest ? "manifest" : "single"], {
    cwd: mode === "compiled" ? dir : process.cwd(), timeout:5000, encoding:"utf8", env:{...env, ...limits}
  });
  if (result.error) throw result.error;
  assert.equal(result.signal, null);
  return {status:result.status, stdout:result.stdout, stderr:result.stderr};
}
function compare(scenario, limits, expected) {
  const reference = run("reference", scenario, limits);
  assert.deepEqual(run("compiled", scenario, limits), reference, `${scenario} ${JSON.stringify(limits)}`);
  assert.equal(reference.status, expected instanceof RegExp ? 1 : 0, reference.stderr);
  if (expected instanceof RegExp) assert.match(reference.stderr, expected);
  else assert.equal(reference.stdout.split("\n")[0], expected);
  return reference.stdout;
}
try {
  execFileSync("scripts/build-app", [scoped, "bench/linked.blood.in", "--manifest", "bench/scoped.json"], {env});
  for (const [id,value,count] of [[1,42,5],[2,-1,5],[3,-2,5],[5,-1,5],[9,-1,3],[10,-1,1]]) {
    const journal = compare(["scoped",String(id)],{},String(value));
    const calls = [...journal.matchAll(/Pool\.(\w+) \[(\d+)\]/g)].map(([,op,arg])=>`${op}:${arg}`);
    assert.deepEqual(calls, count===1 ? ["open:10"] : count===3 ? ["open:9","open:10","close:19"] :
      [`open:${id}`,`open:${id+1}`,`use:${id+11}`,`close:${id+11}`,`close:${id+10}`]);
  }
  compare(["scoped","partial"],{FORMA_STEPS:"0",FORMA_REQUESTS:"0"},/requests consumed: 0\n.*missing grant Pool.close/);
  compare(["scoped","4"],{FORMA_REQUESTS:"5"},/requests consumed: 5\n.*execution cancelled/);
  compare(["scoped","cancel"],{},/requests consumed: 0\n.*execution cancelled/);
  compare(["scoped","6"],{FORMA_REQUESTS:"5"},/requests consumed: 5\n.*expected Int, got Bool/);
  console.log("Nested resources: LIFO cleanup, failed acquisition, body and release failures, cancellation and grants passed");
  execFileSync("scripts/build-app", [single, "bench/linked.blood.in", "update", "examples/aot-host.lisp"], {env});
  const ok = compare("1", {}, "42");
  const caught = compare("2", {}, "-2");
  compare("replay", {}, "-1");
  assert.match(ok, /Users\.find \[1\] :\{:score 41\}\n.*Users\.save \[42\] :42/);
  assert.match(caught, /Users\.find \[2\] Missing:\{:id 2\}/);
  assert.doesNotMatch(caught, /Users\.save/);
  console.log(ok.trim() + "\n" + caught.trim());
  for (const [scenario, diagnostic] of [
    ["3", /expected \{:score Int\}, got Bool/], ["4", /expected \{:id Int\}, got Bool/],
    ["5", /undeclared failure Other for Users.find/], ["6", /missing failure name/],
    ["7", /host:update: unhandled Rejected/], ["forged", /undeclared failure Rejected for Users.find/],
    ["denied", /host:update: missing grant Users.find/], ["partial", /host:update: missing grant Users.save/],
    ["offline", /no host for Users.find/], ["bad-input", /host:update:argument 1: expected Int, got Bool/],
    ["arity", /arity mismatch: expected 1, got 0/]
  ]) compare(scenario, {}, diagnostic);
  // Preflight must reject a missing second grant before consuming fuel for the first request.
  compare("partial", {FORMA_REQUESTS:"0", FORMA_STEPS:"0"}, /missing grant Users.save/);
  execFileSync("scripts/build-app", [multi, "bench/linked.blood.in", "--manifest", "examples/users-app.json"], {env});
  assert.equal(compare(["update","1"], {}, "42"), ok);
  assert.equal(compare(["update","2"], {}, "-2"), caught);
  const direct = compare(["direct-update","1"], {}, "42");
  assert.match(direct,/Users\.find \[1\] :\{:score 41\}\n.*Users\.save \[42\] :42/);
  const skipped = compare(["direct-update","2"], {FORMA_REQUESTS:"1"}, "-2");
  assert.match(skipped,/Users\.find \[2\] Missing:\{:id 2\}/);
  assert.doesNotMatch(skipped,/Users\.save/);
  compare(["direct-update","partial"], {FORMA_REQUESTS:"0",FORMA_STEPS:"0"}, /missing grant Users.save/);
  compare(["direct-update","1"], {FORMA_REQUESTS:"1"}, /service request budget exhausted/);
  compare(["lookup","partial"], {}, "{:score 41}");
  compare(["save-score","denied"], {}, "1");
  compare(["version","1"], {FORMA_REQUESTS:"0"}, '"v1"');
  const delegated = compare(["ensure-score","1"], {}, "41");
  assert.match(delegated,/Users\.find \[1\] :\{:score 41\}/);
  assert.doesNotMatch(delegated,/Scores\.load|Users\.save/);
  const recovered = compare(["ensure-score","2"], {}, "2");
  assert.match(recovered,/Users\.find \[2\] Missing:\{:id 2\}\n.*Users\.save \[2\] :2/);
  assert.doesNotMatch(recovered,/Scores\.load/);
  compare(["ensure-score","partial"], {FORMA_REQUESTS:"0", FORMA_STEPS:"0"}, /missing grant Users.save/);
  for (const [entry, input, diagnostic] of [
    ["lookup", "denied", /host:lookup: missing grant Users.find/],
    ["save-score", "partial", /host:save-score: missing grant Users.save/],
    ["update", "partial", /host:update: missing grant Users.save/],
    ["direct-update", "denied", /host:direct-update: missing grant Users.find/],
    ["direct-update", "7", /host:direct-update: unhandled Rejected/],
    ["direct-update", "forged", /undeclared failure Rejected for Users.find/],
    ["direct-update", "3", /expected \{:score Int\}, got Bool/],
    ["ensure-score", "denied", /host:ensure-score: missing grant Users.find/],
    ["ensure-score", "3", /expected \{:score Int\}, got Bool/],
    ["ensure-score", "4", /expected \{:id Int\}, got Bool/],
    ["ensure-score", "forged", /undeclared failure Rejected for Users.find/],
    ["lookup", "2", /host:lookup: unhandled Missing/],
    ["save-score", "7", /host:save-score: unhandled Rejected/],
    ["lookup", "3", /expected \{:score Int\}, got Bool/],
    ["lookup", "4", /expected \{:id Int\}, got Bool/],
    ["lookup", "forged", /undeclared failure Rejected for Users.find/],
    ["save-score", "bad-input", /host:save-score:argument 1: expected Int, got Bool/],
    ["version", "bad-input", /arity mismatch: expected 0, got 1/]
  ]) compare([entry,input], {}, diagnostic);
  for (const name of ["internal", "unknown", "Users.find"]) {
    assert.deepEqual(run("compiled", [name,"1"], {}), {
      status:1, stdout:"", stderr:`unknown application entry ${name}\n`
    });
  }
  for (const [scenario, expected] of [
    ["1", "42"], ["2", "-2"],
    [["update","1"], "42"], [["update","2"], "-2"],
    [["direct-update","1"], "42"], [["direct-update","2"], "-2"],
    [["ensure-score","1"], "41"], [["ensure-score","2"], "2"],
    [["lookup","1"], "{:score 41}"], [["save-score","42"], "42"]
  ]) {
    const minimum = {};
    for (const [name, maximum, error] of [
      ["STEPS", 256, /execution step budget/], ["REQUESTS", 4, /service request budget/],
      ["DEPTH", 128, /depth limit/], ["MEMORY_BYTES", 16384, /memory budget/],
      ["TEMPORARY_BYTES", 32768, /temporary allocation budget/], ["OUTPUT_BYTES", 1024, /output budget/],
      ["CHECK_STEPS", 4096, /check.*budget/], ["SOLVER_STEPS", 4096, /solver.*budget/]
    ]) {
      const key = `FORMA_${name}`;
      let lo = 0, hi = maximum;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        const limits = {[key]:String(mid)};
        const result = run("reference", scenario, limits);
        if (result.status === 0) hi = mid;
        else { assert.match(result.stderr, error); lo = mid + 1; }
      }
      assert.ok(lo > 0);
      compare(scenario, {[key]:String(lo - 1)}, error);
      compare(scenario, {[key]:String(lo)}, expected);
      minimum[key] = String(lo);
      if (["STEPS","DEPTH","REQUESTS"].includes(name)) {
        for (let n = 0; n < lo; n++) compare(scenario, {[key]:String(n)}, error);
      } else {
        for (const fraction of [0, .25, .5, .75]) compare(scenario, {[key]:String(Math.floor(lo*fraction))}, error);
      }
    }
    compare(scenario, minimum, expected);
    console.log(scenario, minimum);
  }
  for (const [entry, source, diagnostic] of [
    ["absent", "(define f [] (succeed 1))", /expected a named fixed-arity entry/],
    ["f", "(define f [n] (+ n 1))", /must return an Effect/],
    ["f", "(define f [x] (succeed x))", /unsupported compiled host data type var/],
    ["f", "(define f [] (succeed 1)) (f)", /expects declarations only/]
  ]) {
    const path = join(dir, "invalid.lisp");
    writeFileSync(path, source);
    const result = spawnSync("./forma", ["emit-app", entry, path], {env, encoding:"utf8"});
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, diagnostic);
  }
  const manifest = join(dir, "app.json");
  writeFileSync(join(dir, "service.lisp"), "(service Users (: find (-> Int (Effect Int))))");
  writeFileSync(join(dir, "app.lisp"), "(define fetch [id] (Users.find id)) (define zero [] (succeed 0))");
  const fetch = {name:"fetch", grants:["Users.find"]};
  const zero = {name:"zero", grants:[]};
  const spec = {format:"forma-app/v1", program:"app.lisp", preludes:["service.lisp"], entries:[fetch, zero]};
  for (const [override, diagnostic] of [
    [{format:"forma-app/v2"}, /unsupported application format/],
    [{entries:[]}, /expected at least one entry/],
    [{entries:[fetch,fetch]}, /duplicate entry fetch/],
    [{entries:[zero,{name:"", grants:[]}]}, /empty entry name/],
    [{entries:[zero,{name:"absent", grants:[]}]}, /expected a named fixed-arity entry/],
    [{entries:[{...fetch, grants:[]}]}, /fetch: missing grant Users.find/],
    [{entries:[fetch,{...zero, grants:["Users.find"]}]}, /zero: unneeded grant Users.find/],
    [{entries:[{...fetch, grants:["Users.find","Users.find"]}]}, /duplicate grant Users.find/],
    [{entries:[{name:"fetch", grants:"Users.find"}]}, /invalid application manifest/],
    [{program:"/absolute.lisp"}, /expected relative Forma source path/]
  ]) {
    writeFileSync(manifest, JSON.stringify({...spec,...override}));
    const result = spawnSync("./forma", ["emit-app","--manifest",manifest], {env, encoding:"utf8"});
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, diagnostic);
  }
  console.log("Single-entry and manifest contracts, grants, journals and budget boundaries passed");
} finally {
  rmSync(dir, {recursive:true, force:true});
}
