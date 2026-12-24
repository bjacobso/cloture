// Usage: node scripts/generate-http.mjs MANIFEST NEW_DIRECTORY
import {execFileSync} from "node:child_process";
import {mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {createSession} from "../wasm/session.mjs";

const file = path => fileURLToPath(new URL(path, import.meta.url));
const [manifest, out] = process.argv.slice(2);
if (!out || process.argv.length !== 4) throw Error("expected MANIFEST NEW_DIRECTORY");
const contract = JSON.parse(execFileSync(file("../forma"), ["emit-http", "--manifest", manifest],
  {encoding:"utf8", maxBuffer:4*1024*1024}));
if (contract.format !== "forma-http/v1" || !contract.routes.length || contract.routes.length > 256)
  throw Error("expected 1..256 checked HTTP routes");

// Split the wire syntax once. Pass schemas through Forma as opaque JSON;
// their heterogeneous shapes cannot share one homogeneous vector type.
function input(route) {
  const segments = route.path === "/" ? [] : route.path.slice(1).split("/").map(part => {
    if (/[{}\\\x00-\x1f]/.test(part)) throw Error(`unsupported OpenAPI path: ${route.path}`);
    const parameter = part.startsWith(":");
    return {parameter, text:parameter ? part.slice(1) : encodeURIComponent(part)};
  });
  const args = route.args.map(({binding,schema},index) => {
    const colon = binding.indexOf(":");
    return {index, location:colon < 0 ? binding : binding.slice(0,colon),
      name:colon < 0 ? "" : binding.slice(colon+1), schema:JSON.stringify(schema)};
  });
  const failures = route.failures.map(f => ({...f,payload:JSON.stringify(f.payload)}));
  return {entry:route.entry,method:route.method,segments,args,failures,result:JSON.stringify(route.result)};
}

const paths = Object.create(null);
const templates = new Map();
const clients = [];
const ids = new Set();
const media = item => item.content["application/json"];
const session = await createSession(readFileSync(file("../build/forma-session-v1.wasm")), {requests:0});
try {
  session.load("openapi.lisp",readFileSync(file("../preludes/openapi.lisp"),"utf8"));
  for (const route of contract.routes) {
    const op = session.call("generate-route",[input(route)]);
    // OpenAPI forbids distinct path keys with identical template shapes,
    // even when Blood can dispatch them by different methods.
    const shape = op.path.replace(/\{[^{}]+\}/g,"{}");
    if (templates.has(shape) && templates.get(shape) !== op.path)
      throw Error(`inconsistent path parameters: ${templates.get(shape)} and ${op.path}`);
    templates.set(shape,op.path);
    let id = op.operationId;
    for (let i=2; ids.has(id); i++) id = `${op.operationId}_${i}`;
    ids.add(id);
    clients.push([id,op.client]);
    const methods = paths[op.path] ??= {};
    const responses = {};
    const operation = methods[op.client.method.toLowerCase()] = {
      operationId:id, parameters:op.parameters, responses
    };
    for (const p of op.parameters) p.schema = JSON.parse(p.schema);
    if (op.bodies.length) {
      operation.requestBody = op.bodies[0];
      const body = media(operation.requestBody);
      body.schema = JSON.parse(body.schema);
    }
    for (const {status,description,content} of [op.success,...op.errors]) {
      const item = {description,content};
      const payload = media(item);
      if (status === 200) payload.schema = JSON.parse(payload.schema);
      else payload.schema.properties.payload = JSON.parse(payload.schema.properties.payload);
      const previous = responses[status];
      if (!previous) responses[status] = item;
      else {
        previous.description += ` or ${description}`;
        const prior = media(previous);
        prior.schema = {oneOf:[...(prior.schema.oneOf ?? [prior.schema]),payload.schema]};
      }
    }
  }
} finally { session.dispose(); }

const spec = {openapi:"3.1.0",info:{title:"Forma HTTP API",version:"1.0.0"},paths};
// Route data is a JSON array of pairs, never interpolated identifiers or
// executable expressions. The generated module has no Forma dependency.
const client = `const routes = ${JSON.stringify(clients,null,2)};\n` +
  readFileSync(file("http-client.mjs.in"),"utf8");
mkdirSync(out);
try {
  writeFileSync(join(out,"openapi.json"),JSON.stringify(spec,null,2)+"\n",{flag:"wx"});
  writeFileSync(join(out,"client.mjs"),client,{flag:"wx"});
} catch (error) {
  rmSync(out,{recursive:true,force:true});
  throw error;
}
