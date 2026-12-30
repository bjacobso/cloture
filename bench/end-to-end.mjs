// CLI contract tests independent of the Blood implementation. Run after
// blood test (which exercises the matching host record/replay scenario).
import { strict as assert } from "node:assert";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "../scripts/child.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function cli(args, input = "", status = 0, limits = {}) {
  const p = spawnSync("./forma", args, {input, encoding: "utf8", timeout: 5000, env:{...process.env,...limits}});
  if (p.error) throw p.error;
  assert.equal(p.status, status, p.stderr);
  return p;
}

function readEntity(text) {
  const {format, value} = JSON.parse(text);
  assert.equal(format, "forma-data/v1", "unsupported format");
  assert.equal(typeof value.name, "string");
  assert.equal(value.fields.type, "object");
  assert.deepEqual(value.fields.required, Object.keys(value.fields.properties));
  for (const spec of Object.values(value.fields.properties)) {
    assert.ok(["string", "boolean"].includes(spec.type));
  }
  return value;
}

const customer = "examples/customer.lisp";
const checked = cli(["check", customer]).stdout;
assert.match(checked, /display-name : \(-> \{:name a & b\} a\)/);
assert.match(checked, /lookup-name : \(-> Int \(Effect String \[\] \[Directory.lookup\]\)\)/);
const emitted = cli(["emit-json", customer]).stdout;
assert.equal(emitted, cli(["emit-json", customer]).stdout);
const entity = readEntity(emitted);
assert.throws(() => readEntity(emitted.replace("v1", "v2")), /unsupported format/);
const docs = [`# ${entity.name}`, ...Object.entries(entity.fields.properties)
  .map(([name, spec]) => `- ${name}: ${spec.type}`)].join("\n");
assert.equal(docs, "# Customer\n- active: boolean\n- name: string");
assert.deepEqual(entity.fields, {
  type:"object", properties:{active:{type:"boolean"}, name:{type:"string"}},
  required:["active","name"], additionalProperties:false,
});
const repl = cli(["repl", customer], [
  ":type Customer", "(get Customer :fields)", '(display-name {:name "Ada"})', ":quit",
].join("\n"));
assert.match(repl.stdout, /\{:name Symbol :fields Type\}\n\{:name String :active Bool\}\n"Ada"/);
console.log("customer: checked interface, deterministic schema, documentation and REPL agree");

const dir = mkdtempSync(join(tmpdir(), "forma-e2e-"));
try {
  const wrap = value => JSON.stringify({format:"forma-data/v1", value});
  const schema = join(dir,"schema.json");
  const load = ["import-json","-"];
  const validate = [...load,schema];
  const reject = (args,input,pattern,limits) => {
    const result = cli(args,input,1,limits);
    assert.equal(result.stdout,"");
    assert.match(result.stderr,pattern);
  };
  assert.deepEqual(JSON.parse(cli(load,emitted).stdout),JSON.parse(emitted));
  const wide = wrap(["MIN","MAX"]).replace('"MIN"',"-9223372036854775808").replace('"MAX"',"9223372036854775807");
  assert.equal(cli(load,wide).stdout.trim(),wide);
  assert.equal(JSON.parse(cli(load,wrap("🤝").replace("🤝","\\ud83e\\udd1d")).stdout).value,"🤝");
  assert.equal(JSON.parse(cli(load,wrap("\\ud800")).stdout).value,"\\ud800");
  for (const invalid of ["", "{", "[]", wrap(1)+" {}", wrap(0).replace("v1","v2"),
    '{"format":"forma-data/v1"}', '{"format":"forma-data/v1","value":1,"extra":false}',
    '{"format":"forma-data/v1","value":1,"v\\u0061lue":2}',
    wrap({x:1}).replace('"x":1','"x":1,"x":2'), wide.replace("5807","5808"),
    wrap("\ud800"),wrap("\udc00"),wrap(1).replace(":1}",":1e999}")]) reject(load,invalid,/artifact/);
  writeFileSync(schema,wrap(entity.fields));
  const ada = wrap({active:true,name:"Ada"});
  assert.equal(cli(validate,ada).stdout.trim(),ada);
  for (const bad of [{active:true},{active:1,name:"Ada"},{active:true,name:"Ada",extra:1}])
    reject(validate,wrap(bad),/does not match schema/);
  const model = join(dir,"model.lisp");
  writeFileSync(model,`(form (schema t) :types {:t Type} :ir Type t)
    (schema {:ids (Vector Int) :role (Optional (Union "admin" "user"))})`);
  writeFileSync(schema,cli(["emit-json",model]).stdout);
  for (const value of [{ids:[]},{ids:[1,2],role:"admin"}])
    assert.equal(cli(validate,wrap(value)).stdout.trim(),wrap(value));
  for (const value of [{ids:["str"]},{ids:[],role:"root"}])
    reject(validate,wrap(value),/does not match schema/);
  writeFileSync(model,`(form (schema t) :types {:t Type} :ir Type t)
    (schema {:rank (Nullable Int) :label (Optional String)})`);
  writeFileSync(schema,cli(["emit-json",model]).stdout);
  for (const value of [{rank:null},{rank:0,label:""}])
    assert.deepEqual(JSON.parse(cli(validate,wrap(value)).stdout).value,value);
  for (const value of [{},{rank:false},{rank:1,label:null}])
    reject(validate,wrap(value),/does not match schema/);
  for (const invalid of [{type:"array",items:{type:"unknown"}},{type:"array"},
    {type:["null","null"]},{type:["boolean","integer"]},{type:["string","null"],enum:["a"]},
    {type:"string",enum:["a","a"]},{type:"integer",minimum:0},
    {...entity.fields,required:["missing"]},{...entity.fields,required:["name","name"]},
    {...entity.fields,additionalProperties:true}]) {
    writeFileSync(schema,wrap(invalid));
    reject(validate,wrap([]),/invalid artifact schema/);
  }
  writeFileSync(schema,wrap({type:"string",const:":ok"}));
  assert.equal(cli(validate,wrap(":ok")).stdout.trim(),wrap(":ok"));
  reject(validate,wrap("other"),/does not match schema/);
  reject(validate,wrap(":ok"),/checking step budget/,{FORMA_CHECK_STEPS:0});
  for (const key of ["PARSE_DEPTH","PARSE_NODES","MEMORY_BYTES","TEMPORARY_BYTES","OUTPUT_BYTES"])
    reject(load,ada,/artifact/,{[`FORMA_${key}`]:0});
  console.log("artifact import: generated schemas, exact i64, invalid data, version, duplicate keys and limits passed");

  const bundle = JSON.parse(readFileSync("examples/shop.json", "utf8"));
  const bundlePath = join(dir, "bundle.json");
  const stage = data => writeFileSync(bundlePath, JSON.stringify(data));
  stage(bundle);
  assert.match(cli(["project", "check", bundlePath]).stdout, /price : \(-> Int Int\)/);
  assert.equal(cli(["project", "run", bundlePath]).stdout.trim(), "18");
  assert.equal(cli(["project", "call", bundlePath, "price", "6"]).stdout.trim(), "22");
  assert.deepEqual(JSON.parse(cli(["project", "emit-json", bundlePath]).stdout), {format:"forma-data/v1", value:18});
  for (const [data, expected] of [
    [{...bundle, format:"forma-source/v2"}, /unsupported source format/],
    [{...bundle, preludes:[]}, /unbound symbol base/],
    [{...bundle, files:[...bundle.files, bundle.files[0]]}, /duplicate project file/],
    [{...bundle, files:bundle.files.filter(x => x.path !== "/lib/math.lisp")}, /cannot read/],
    [{...bundle, files:[{path:"/x/../app", source:"1"}]}, /normalized absolute/],
    [{format:"forma-source/v1"}, /invalid Forma source bundle/],
  ]) {
    stage(data);
    const invalid = cli(["project", "emit-json", bundlePath], "", 1);
    assert.equal(invalid.stdout, "");
    assert.match(invalid.stderr, expected);
  }
  console.log("source bundle: isolated linking, checking, invocation, export and invalid inputs");
  mkdirSync(join(dir, "examples"));
  mkdirSync(join(dir, "preludes"));
  writeFileSync(join(dir, "preludes/entities.lisp"), readFileSync("preludes/entities.lisp"));
  const invalid = join(dir, customer);
  writeFileSync(invalid, readFileSync(customer, "utf8").replace(":name String", ":name Unknown"));
  const failure = cli(["emit-json", invalid], "", 1);
  assert.equal(failure.stdout, "");
  assert.match(failure.stderr, /customer\.lisp:3:25: unknown type Unknown/);
  console.log("invalid schema: located rejection, no artifact");
} finally {
  rmSync(dir, {recursive:true, force:true});
}

const metadata = JSON.parse(cli(["emit-json", "examples/greetings.lisp"]).stdout).value;
assert.deepEqual(metadata.http.operation, metadata.rpc.operation);
assert.deepEqual(metadata.mcp.operation, metadata.rpc.operation);
assert.equal(metadata.rpc.operation.input.properties.name.type, "string");
assert.equal(metadata.rpc.operation.output.properties.message.type, "string");
assert.equal(metadata.example.message, "Hello, Ada");
console.log("greetings: three descriptions share the checked contract");

const updated = cli(["repl"], [
  "(define fee [n] (+ n 1))", "(define total [n] (* 2 (fee n)))",
  "(define fee [n] false)", "(total 5)", "(define fee [n] (+ n 2))",
  ":compare (total 5)", ":quit",
].join("\n"));
assert.match(updated.stderr, /expected Int, got Bool/);
assert.match(updated.stdout, /12\nupdated fee\nprevious: 12\ncurrent: 14/);
console.log("REPL: failed edit rolled back and valid edit compared");
