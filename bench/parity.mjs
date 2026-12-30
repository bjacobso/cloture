// Optional migration audit. Read the pinned git objects, never the working tree.
import { execFileSync, spawnSync } from "../scripts/child.mjs";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { load } from "./wasm.mjs";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pairs } from "./checker-pairs.mjs";

const cwd = resolve(process.argv[2] ?? "../forma-lang");
const revision = "2bcc5dbedfaa103e0e296d66a0f8fab737bf0da2";
const tree = `${revision}:conformance/fixtures/typecheck`;
const git = (...args) => execFileSync("git", args, {cwd, encoding: "utf8"});
const names = git("ls-tree", "-d", "--name-only", tree).trim().split("\n");
const out = "build/parity";
mkdirSync(out, {recursive: true});

// Only translate type spellings that have a direct counterpart. Retain
// differences in function grouping, warning policies and diagnostic spans.
function normalize(type) {
  return type.replace(/List<([^<>]+)>/g, "(Vector $1)")
    .replace(/Maybe<([^<>]+)>/g, "(Maybe $1)")
    .replace(/\bt0\b/g, "a")
    .replace(/^(\w+(?: -> \w+)+)$/, s => `(-> ${s.split(" -> ").join(" ")})`);
}

function category(message, source) {
  if (/missing case /.test(message)) return "typecheck/pattern-exhaustiveness";
  if (/duplicate case |unreachable case after wildcard/.test(message)) return "typecheck/pattern-redundancy";
  if (/expected \{.*\}, got \{/.test(message)) return "typecheck/type-mismatch";
  if (/wrong type arity for /.test(message)) return "typecheck/kind-mismatch";
  if (/no instance for /.test(message)) return "typecheck/missing-instance";
  if (/unknown typeclass /.test(message)) return "typecheck/unknown-typeclass";
  if (/infinite type/.test(message)) return "typecheck/occurs-check";
  if (/missing field /.test(message)) return "typecheck/missing-field";
  if (/unbound symbol /.test(message)) return "typecheck/unbound-symbol";
  if (/expected \(-> .*?, got /.test(message) && !source.trimStart().startsWith("(: ")) return "typecheck/not-callable";
  if (/expected .+?, got /.test(message)) return "typecheck/type-mismatch";
  if (/expects .*arguments|fn expects/.test(message)) return "typecheck/arity";
  if (/let expects/.test(message)) return "typecheck/form-shape";
  return null;
}

const counts = {};
const check = process.argv.includes("--wasm") ? await load(readFileSync("build/forma-api.wasm"), "check") : null;
const run = check && await load(readFileSync("build/forma-api.wasm"), "run");
const paired = [];
const results = names.map(name => {
  const source = git("show", `${tree}/${name}/source.lisp`);
  const {normalized, success} = JSON.parse(git("show", `${tree}/${name}/expected.json`));
  const file = `${out}/${name}.lisp`;
  writeFileSync(file, source);
  const p = spawnSync("./forma", ["check", file], {encoding: "utf8", timeout: 5000});
  if (p.error || ![0, 1].includes(p.status)) throw p.error ?? Error(`${name}: ${p.signal ?? p.status}`);
  const printed = p.stdout.trim().split("\n").at(-1);
  const diagnostic = p.stderr.trim().replace(`${file}:`, "");
  if (check) {
    let observed;
    try { observed = [0, check(source)]; }
    catch (error) {
      if (error instanceof WebAssembly.RuntimeError) throw error;
      observed = [1, error.message.replace(/^input:/, "")];
    }
    assert.deepEqual(observed, [p.status, p.status ? diagnostic : p.stdout.trim()], name);
  }
  const expected = success ? normalize(normalized.type) : normalized.diagnostics[0].code;
  const actual = p.status === 0 ? printed : category(diagnostic, source);
  let status = "different";
  if (success && !normalized.diagnostics.length && p.status === 0 && actual === expected) status = "type-agrees";
  else if (!success && p.status === 1 && actual === expected) status = "category-agrees";
  else if (!success && p.status === 0) status = "unexpected-accept";
  const pair = pairs[name];
  if (pair) {
    assert.equal(normalized.diagnostics[0]?.code ?? normalized.type, pair.reference, name);
    assert.equal(p.status, pair.diagnostic ? 1 : 0, name);
    assert.equal(pair.diagnostic ? diagnostic : printed, pair.diagnostic ?? pair.signature, name);
    const companion = source.replace(...pair.edit);
    assert.notEqual(companion, source, name);
    const path = `${out}/${name}.paired.lisp`;
    writeFileSync(path, companion);
    const cli = mode => execFileSync("./forma", [mode, path], {encoding:"utf8", timeout:5000}).trim();
    assert.equal(cli("check").split("\n").at(-1), pair.type, name);
    assert.equal(cli("run"), pair.value, name);
    if (check) {
      assert.equal(check(companion).split("\n").at(-1), pair.type, name);
      assert.equal(run(companion), pair.value, name);
    }
    if (pair.policy) status = `intentional:${pair.policy}`;
    paired.push(name);
  }
  counts[status] = (counts[status] ?? 0) + 1;
  return {name, status, expected, actual, diagnostic, reference: normalized};
});
writeFileSync(`${out}/report.json`, JSON.stringify({revision, counts, results}, null, 2));
console.log(`${names.length} v1 cases at ${revision.slice(0, 8)}`, counts);
if (check) console.log("Native and Wasm checker output agrees for all fixtures.");
console.log(`Full observations: ${out}/report.json`);
assert.equal(paired.length, Object.keys(pairs).length);
console.log(`${paired.length} paired regressions passed`);
if (counts["unexpected-accept"] || counts.different) process.exitCode = 1;
