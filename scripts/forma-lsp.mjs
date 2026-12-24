#!/usr/bin/env node
// LSP transport only. The Blood project checker resolves imports, expands
// preludes and infers the types of both declarations and their uses.
import {spawn} from "node:child_process";
import {readFileSync, realpathSync, statSync} from "node:fs";
import {isAbsolute, relative, resolve, sep} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const compiler = fileURLToPath(new URL("../forma",import.meta.url));
const documents = new Map();
const limit = 8 * 1024 * 1024;
let root, preludes = [], stopped = false;
function send(message) {
  const body = JSON.stringify({jsonrpc:"2.0",...message});
  process.stdout.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
}
function local(path) {
  const rel = relative(root,path);
  if (!rel || rel===".." || rel.startsWith(".."+sep) || isAbsolute(rel)) throw Error("File outside workspace");
  return "/"+rel.split(sep).join("/");
}
function source(path) {
  const disk = resolve(root,"."+path);
  if (!path.endsWith(".lisp") || local(disk)!==path) throw Error(`Invalid Forma path: ${path}`);
  const open = documents.get(path);
  if (open) return open.text;
  if (realpathSync(disk)!==disk) throw Error(`Symlink outside project snapshot: ${path}`);
  const stat = statSync(disk);
  if (!stat.isFile() || stat.size>limit) throw Error(`Invalid Forma source: ${path}`);
  return new TextDecoder("utf-8",{fatal:true}).decode(readFileSync(disk));
}
// One request at a time, in LSP message order. Keep a small LRU of warm
// checkers; closing a document or losing a worker discards its snapshots.
const workers=new Map();
function closeWorker(entry) {
  workers.get(entry)?.kill();
  workers.delete(entry);
}
function check(entry,input) {
  let child=workers.get(entry);
  workers.delete(entry);
  if (!child) {
    if (workers.size>=4) closeWorker(workers.keys().next().value);
    child=spawn(compiler,["editor"],{stdio:["pipe","pipe","inherit"]});
    child.stdout.setEncoding("utf8");
    child.stdin.on("error",()=>child.kill());
    child.on("exit",()=>{ if (workers.get(entry)===child) workers.delete(entry); });
  }
  workers.set(entry,child);
  return new Promise((resolve,reject)=>{
    let output="";
    const timer=setTimeout(()=>fail(Error("Forma checker timed out")),5000);
    function cleanup() {
      clearTimeout(timer);
      child.stdout.off("data",read);
      child.off("error",fail);
      child.off("close",closed);
    }
    function fail(error) {
      cleanup();
      closeWorker(entry);
      reject(error);
    }
    function closed() { fail(Error("Forma checker stopped")); }
    function read(chunk) {
      output+=chunk;
      if (output.length>limit) return fail(Error("Editor response exceeds 8 MiB"));
      if (!output.endsWith("\n")) return;
      cleanup();
      try { resolve(JSON.parse(output)); } catch (error) { fail(error); }
    }
    child.once("error",fail);
    child.once("close",closed);
    child.stdout.on("data",read);
    child.stdin.write(input+"\n");
  });
}
async function inspect(entry, entryText) {
  const files = new Map();
  let bytes = 0;
  function add(path) {
    const text = path===entry && entryText!==undefined ? entryText : source(path);
    bytes += Buffer.byteLength(text);
    if (bytes>limit) throw Error("Editor project exceeds 8 MiB");
    files.set(path,text);
  }
  for (const path of new Set([...preludes,entry])) add(path);
  // Ask the module loader which imported file it needs. Never interpret
  // source syntax here or let an import reach outside the virtual project.
  for (;;) {
    const input = JSON.stringify({format:"forma-source/v1",entry,preludes:preludes.filter(p=>p!==entry),
      files:Array.from(files,([path,source])=>({path,source}))});
    if (Buffer.byteLength(input)>limit) throw Error("Editor bundle exceeds 8 MiB");
    const report=await check(entry,input);
    if (report.sites) return {files,...report};
    const message = report.message || "Forma checker failed";
    const missing = /^(\/[^\n]+\.lisp): cannot read UTF-8 source$/.exec(message);
    if (!missing || files.has(missing[1]) || files.size>=64) return {files,message,problem:report};
    try { add(missing[1]); } catch { return {files,message,problem:report}; }
  }
}
function location(at,lines) {
  const m = /^(.*):(\d+):(\d+)$/.exec(at);
  if (!m || !lines.has(m[1])) return;
  const line = Number(m[2])-1;
  const text = lines.get(m[1])[line] ?? "";
  // Blood locations are one-based UTF-8 byte columns. LSP defaults to UTF-16.
  const character = Buffer.from(text).subarray(0,Number(m[3])-1).toString().length;
  const token = /^[^\s()[\]{}";]+/u.exec(text.slice(character))?.[0] ?? text.slice(character,character+1);
  return {path:m[1],range:{start:{line,character},end:{line,character:character+token.length}}};
}
const zero = {line:0,character:0};
function publish(doc,diagnostics) {
  send({method:"textDocument/publishDiagnostics",params:{uri:doc.uri,version:doc.version,diagnostics}});
}
function diagnostic(message,entry,lines,problem) {
  const [primary,...frames]=message.split("\n  expanded ");
  const match = /^(.*?:\d+:\d+): ([\s\S]*)$/.exec(primary);
  const site=problem?.primary;
  const loc = site ? location(`${site.path}:${site.line}:${site.column}`,lines) : match && location(match[1],lines);
  const here = loc?.path===entry;
  const result={severity:1,source:"forma",message:here?(problem?.detail??match[2]):primary,
    range:here?loc.range:{start:zero,end:zero}};
  if (problem?.code) {
    result.code=problem.code;
    result.data={primary:problem.primary,frames:problem.frames};
  }
  const related=[];
  function add(site,message) {
    const pos=location(site,lines);
    if (!pos) return;
    const uri=pathToFileURL(resolve(root,"."+pos.path)).href;
    related.push({location:{uri,range:pos.range},message});
  }
  for (const line of problem?.frames??frames) {
    let frame=line;
    if (typeof line==="string") try { frame=JSON.parse(line); } catch { continue; }
    if (!Array.isArray(frame?.arguments)) continue;
    add(frame.definition,`${frame.name} defined here`);
    add(frame.invocation,`${frame.name} invoked here`);
    frame.arguments.forEach((arg,i)=>add(arg,`${frame.name} argument ${i+1}`));
  }
  if (related.length) result.relatedInformation=related;
  return result;
}
async function refresh(changed) {
  for (const [entry,doc] of documents) {
    // Failed loads may have stopped before discovering all imports.
    if (changed && doc.dependencies && !doc.dependencies.has(changed)) continue;
    doc.dependencies = undefined;
    doc.sites = [];
    const diagnostics = [];
    try {
      let {files,sites,message,errors=[],diagnostics:details=[],problem} = await inspect(entry);
      let lines = new Map(Array.from(files,([path,text])=>[path,text.split("\n")]));
      if (message) {
        const match = /^(.*?:\d+:\d+): ([\s\S]*)$/.exec(message);
        const loc = match && location(match[1],lines);
        const here = loc?.path===entry;
        diagnostics.push(diagnostic(message,entry,lines,problem));
        // Recheck complete lines only. Blood decides whether the prefix
        // is a program; never reuse types from an older document version.
        if (here && /^(unclosed form|unclosed string|unbound symbol )/.test(match[2])) {
          let end = loc.range.start.line;
          for (let attempt=0; attempt<3; attempt++) {
            const prefix = lines.get(entry).slice(0,end).join("\n");
            const recovered = await inspect(entry,prefix);
            if (recovered.sites) {
              sites = recovered.sites;
              errors = recovered.errors;
              details = recovered.diagnostics??[];
              lines = new Map(Array.from(recovered.files,([path,text])=>[path,text.split("\n")]));
              break;
            }
            const outer = /^(.*?:\d+:\d+): unclosed form$/.exec(recovered.message);
            const start = outer && location(outer[1],lines);
            if (start?.path!==entry || start.range.start.line>=end) break;
            end = start.range.start.line;
          }
        }
      } else {
        doc.dependencies = new Set(files.keys());
      }
      errors.forEach((error,i)=>diagnostics.push(diagnostic(error,entry,lines,details[i])));
      for (const site of sites??[]) {
        const loc = location(site.at,lines);
        if (loc) doc.sites.push({...site,...loc,target:location(site.target,lines)});
      }
    } catch (error) {
      diagnostics.push({severity:1,source:"forma",message:error.message,range:{start:zero,end:zero}});
    }
    publish(doc,diagnostics);
  }
}
// LSP changes are sequential. JavaScript string indices already count
// UTF-16 units; exclude the CR of a CRLF pair from the line length.
function offset(text,{line,character}) {
  if (!Number.isSafeInteger(line) || !Number.isSafeInteger(character) || line<0 || character<0) return -1;
  let start=0;
  for (let i=0;i<line;i++) {
    start=text.indexOf("\n",start)+1;
    if (!start) return -1;
  }
  let end=text.indexOf("\n",start);
  if (end<0) end=text.length;
  else if (end>start && text[end-1]==="\r") end--;
  return Math.min(start+character,end);
}
function applyChanges(text,changes) {
  for (const change of changes) {
    if (typeof change.text!=="string") return;
    if (!change.range) text=change.text;
    else {
      if (text===undefined) return;
      const start=offset(text,change.range.start), end=offset(text,change.range.end);
      if (start<0 || end<start) return;
      text=text.slice(0,start)+change.text+text.slice(end);
    }
    if (text.length>limit) throw Error("Editor document exceeds 8 MiB");
  }
  return text;
}
function handle({method,params:p={},id}) {
  const reply = result=>send({id,result});
  if (method==="exit") process.exit(stopped?0:1);
  if (method==="shutdown") { stopped=true; return reply(null); }
  if (method==="initialize") {
    root = realpathSync(p.rootUri?fileURLToPath(p.rootUri):process.cwd());
    preludes = (p.initializationOptions?.preludes??[]).map(path=>local(resolve(root,path)));
    return reply({capabilities:{textDocumentSync:2,hoverProvider:true,definitionProvider:true,
      completionProvider:{},documentSymbolProvider:true}});
  }
  if (method==="workspace/didChangeWatchedFiles") return refresh();
  if (p.textDocument) {
    const {uri,text,version}=p.textDocument;
    const path=local(fileURLToPath(uri));
    const doc=documents.get(path);
    if (method==="textDocument/didOpen" || method==="textDocument/didChange") {
      if (doc && version<=doc.version) return;
      const next=method==="textDocument/didOpen"?text:applyChanges(doc?.text,p.contentChanges);
      if (typeof next!=="string") return;
      documents.set(path,{uri,version,text:next});
      return refresh(path);
    }
    if (method==="textDocument/didClose") {
      closeWorker(path);
      documents.delete(path);
      publish({uri},[]);
      return refresh(path);
    }
    const defs=doc?.sites.filter(s=>s.definition)??[];
    if (method==="textDocument/completion") return reply(defs.map(s=>({label:s.definition,detail:s.typeText})));
    if (method==="textDocument/documentSymbol") return reply(defs.filter(s=>s.path===path).map(s=>({
      name:s.definition,detail:s.typeText,kind:/^(?:.* => )?\(->/.test(s.typeText)?12:13,range:s.range,selectionRange:s.range})));
    if (method==="textDocument/hover" || method==="textDocument/definition") {
      const pos=p.position;
      const site=doc?.sites.find(s=>s.path===path && s.range.start.line===pos.line &&
        s.range.start.character<=pos.character && pos.character<s.range.end.character);
      if (!site) return reply(null);
      if (method==="textDocument/hover") return reply({range:site.range,contents:{kind:"plaintext",value:site.typeText}});
      const def=site.target;
      return reply(def?{uri:pathToFileURL(resolve(root,"."+def.path)).href,range:def.range}:null);
    }
  }
  if (id!==undefined) send({id,error:{code:-32601,message:"Method not found"}});
}
let buffer=Buffer.alloc(0);
for await (const chunk of process.stdin) {
  buffer=Buffer.concat([buffer,chunk]);
  while (true) {
    const end=buffer.indexOf("\r\n\r\n");
    if (end<0) { if (buffer.length>8192) process.exit(1); break; }
    const length=Number(/^Content-Length:\s*(\d+)\s*$/im.exec(buffer.toString("ascii",0,end))?.[1]);
    if (!Number.isSafeInteger(length) || length>limit) process.exit(1);
    if (buffer.length<end+4+length) break;
    const body=buffer.toString("utf8",end+4,end+4+length);
    buffer=buffer.subarray(end+4+length);
    let message;
    try { message=JSON.parse(body); await handle(message); }
    catch (error) {
      if (!message || message.id!==undefined) send({id:message?.id??null,error:{code:message?-32602:-32700,message:error.message}});
    }
  }
}
for (const path of workers.keys()) closeWorker(path);
