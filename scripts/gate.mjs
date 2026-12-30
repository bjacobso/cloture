import {spawnSync} from "./child.mjs";
import {fileURLToPath} from "node:url";
import {features} from "../bench/programs.mjs";

const args = process.argv.slice(2);
if (args.length > 1 || args.some(arg => arg !== "--full")) {
  console.error("Usage: node scripts/gate.mjs [--full]");
  process.exit(2);
}
const full = args.includes("--full");
const cwd = fileURLToPath(new URL("../", import.meta.url));
const blood = process.env.BLOOD || "blood";
const node = process.execPath;

function stage(name, command, ...args) {
  console.log(`RUN ${name}`);
  const run = spawnSync(command, args, {cwd, encoding:"utf8", maxBuffer:16 << 20,
    stdio:["ignore","pipe","pipe"],timeout:3600000});
  if (run.error || run.status !== 0) {
    console.error(`FAIL ${name}`);
    console.error(run.error?.message || run.signal || `${run.stdout}${run.stderr}`.trim());
    process.exit(run.status || 1);
  }
  const summary = (run.stdout || run.stderr).trim().split("\n").at(-1);
  console.log(`PASS ${name}${summary ? ` — ${summary}` : ""}`);
}

stage("non-interactive children", node, "bench/child.mjs");
stage("build CLI", blood, "build");
stage("build Wasm", node, "scripts/build-wasm.mjs");
if (full) stage("build native session", node, "scripts/build-native.mjs");
stage("blood test", blood, "test");
stage("blood lint", blood, "lint");
stage("core inventory", node, "bench/core-inventory.mjs");
stage("fixture coverage", node, "conformance/run.mjs", "--coverage");
for (const target of ["native","wasm"])
  stage(`conformance ${target}`, node, "conformance/run.mjs", node, "conformance/blood.mjs", target);
stage("conformance Python", node, "conformance/run.mjs", "python3", "conformance/reference.py");
stage("edition compatibility",node,"conformance/edition.mjs");
stage("core judgments", node, "bench/core-cases.mjs");
stage("row signature instances",node,"bench/row-instances.mjs");
stage("instance descent",node,"bench/instance-descent.mjs");
stage("source-free core",node,"bench/core-agreement.mjs",full?"10000":"10");
stage("unchecked agreement", node, "bench/agreement.mjs");
stage("unchecked profile",node,"conformance/run.mjs","--unchecked");
stage("project profile",node,"conformance/projects.mjs");
stage("artifact round trips",node,"bench/end-to-end.mjs");
stage("authority profile",node,"conformance/authority.mjs");
stage("boundary profile",node,"conformance/boundaries.mjs");
stage("Forma expectations",node,"bench/test-prelude.mjs");
stage("Forma test CLI",node,"bench/test-cli.mjs");
stage("Forma reference checks",node,"bench/test-references.mjs");
const properties=["money","sets","data"].map(name=>`examples/properties/${name}.lisp`);
stage("Forma properties","./forma","test",...properties);
stage("Text search and padding",node,"bench/text-search.mjs");
stage("Binary64 decimal notation",node,"bench/decimal.mjs");
stage("Expense import",node,"bench/expense-import.mjs");
stage("OpenAPI response groups",node,"bench/response-groups.mjs");
stage("OpenAPI generation",node,"bench/openapi.mjs","--projection-only");
if (full) {
  stage("Three-target properties",node,"scripts/test.mjs",...properties);
  stage("Property shrinking",node,"bench/properties.mjs");
  stage("Forma live reference",node,"scripts/test.mjs","--references","examples/references/live.mjs","examples/references/squares.lisp");
  stage("Forma suites",node,"scripts/test.mjs","examples/tests/smoke.lisp","examples/tests/money-days.lisp","examples/tests/expenses.lisp");
  stage("Forma backend fault",node,"bench/test-targets.mjs");
  stage("isolated Python", node, "bench/independent.mjs");
  stage("CLI and Wasm budgets", node, "bench/budgets.mjs");
  stage("Wasm sessions", node, "bench/sessions.mjs");
  stage("native sessions", "python3", "bench/native.py");
  stage("worker allocation profile","python3","bench/allocations.py");
  stage("concurrent MCP cancellation","python3","bench/mcp-cancel.py");
  stage("compiled nullable contracts",node,"bench/linked-data.mjs");
  stage("package contacts",node,"scripts/build-contacts.mjs");
  stage("SQLite HTTP restart",node,"bench/contacts.mjs");
  stage("suspended local bindings",node,"bench/debug.mjs");
  stage("host data profile",node,"conformance/host-data.mjs");
  stage("revision profile",node,"conformance/revisions.mjs");
  stage("generator blind spots", "python3", "bench/fault-fixtures.py");
  stage("web", node, "experiments/web/verify.mjs");
  stage("desktop scene", "sh", "experiments/blood-ui/build.sh");
  stage("desktop input", "python3", "experiments/blood-ui/verify.py");
  stage("web scene", node, "experiments/web/build-scene.mjs");
  stage("canvas", node, "experiments/web/verify-canvas.mjs","--serve");
  stage("review canvas",node,"experiments/web/verify-review.mjs");
  stage("snapshots", node, "experiments/web/snapshots.mjs");
  stage("checked model snapshots",node,"experiments/web/model-snapshots.mjs");
  stage("review desk model",node,"examples/expenses/review.mjs");
  stage("live policy",node,"examples/expenses/edit-rule.mjs");
  stage("lending", node, "bench/lending.mjs");
  stage("independent lending",node,"bench/lending-independent.mjs");
  stage("finite expense comparisons",node,"examples/expenses/explore.mjs");
  stage("Blood libraries",node,"bench/blood-library.mjs","--parity");
  stage("Effect TypeScript",node,"backends/effect/verify.mjs");
  stage("JSON agreement",node,"bench/json.mjs");
  stage("Unicode lowercasing",node,"bench/unicode.mjs");
  stage("bounded DEFLATE",node,"bench/inflate.mjs");
  stage("IEEE checksum",node,"bench/crc32.mjs");
  stage("three-way program agreement",node,"bench/targets.mjs","--programs-only");
  stage("expense journeys", node, "examples/expenses/run.mjs", "--standalone");
  stage("expense libraries",node,"bench/expense-targets.mjs");
  stage("expense service",node,"examples/expenses/service.mjs");
  stage("expense batch profile",node,"bench/expense-batch.mjs");
  stage("expense decision throughput",node,"bench/expense-speed.mjs");
  stage("money and date reference", "python3", "bench/money-days.py");
  stage("keyed collections",node,"bench/keyed.mjs");
  stage("text costs",node,"bench/text-cost.mjs");
  stage("policy expansion", node, "bench/expense-policy.mjs");
  stage("standalone integer division", node, "bench/aot-quot.mjs");
  stage("text library", node, "bench/text.mjs");
  stage("generated programs and core model", node, "bench/fuzz.mjs", "--model", "--seed", "1", "--count", "100");
  stage("generated standalone executables", node, "bench/fuzz.mjs", "--standalone");
  stage("standalone primitive calls and effects", node, "bench/standalone.mjs");
  stage("linked host agreement",node,"bench/linked.mjs");
  stage("execution step boundaries", node, "bench/step-sweep.mjs");
  for (const feature of Object.keys(features)) {
    const args = ["bench/fuzz.mjs","--feature",feature,"--seed","1","--count","100"];
    stage(`generated ${feature}`,node,...args);
    stage(`${feature} negative control`,node,...args,"--plant");
  }
  stage("checked mutations", node, "bench/soundness.mjs", "--count", "110");
  stage("generated revisions", node, "bench/revise-fuzz.mjs", "--seed", "1", "--count", "20");
  stage("revision checkpoints", node, "bench/revision-memory.mjs", "60");
  stage("vector library comparison", node, "bench/vector-library.mjs");
  stage("sequencing macro",node,"bench/do-library.mjs");
  stage("resource macros",node,"bench/resource-library.mjs");
  stage("direct-style expansion",node,"bench/direct-library.mjs");
  stage("explicit absence",node,"bench/optional-library.mjs");
  stage("derived forms",node,"bench/form-library.mjs");
  stage("explicit dictionaries",node,"bench/dictionaries.mjs");
  stage("handler resumption",node,"bench/handlers.mjs");
  stage("evaluator negative control", node, "bench/fuzz.mjs", "--plant", "--count", "100");
}
