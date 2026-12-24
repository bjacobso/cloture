import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {basename} from "node:path";
import {pathToFileURL} from "node:url";
import {coreGraph} from "../../bench/core-graph.mjs";

function ident(s,at){
  const id=s.replaceAll("-","_").replace(/\?$/,"_p");
  if(!/^[A-Za-z][A-Za-z0-9_]*$/.test(id)) throw Error(`${at}: unsupported Blood identifier ${s}`);
  return id;
}

// Use the same internal Item representation as standalone code, but
// copy across the host boundary before dropping the call's version pool.
function boundary(){
  const types=new Map(), declarations=[];
  function codec(t,at){
    const key=JSON.stringify(t);
    if(types.has(key)) return types.get(key);
    const id=types.size;
    const c={pack:`pack${id}`,unpack:`unpack${id}`};
    types.set(key,c);
    const scalar=new Map([["String",["str","Text"]],["Symbol",["str","Symbol"]],
      ["Int",["i64","Int"]],["Bool",["bool","Bool"]]]).get(t.tag);
    const bad=`fail Problem { message: "expected ${ident(t.tag,at)} at library boundary" }`;
    let pack,unpack;
    if(scalar){
      const [ty,tag]=scalar;
      c.type=ty;
      pack=`.${tag}(x.clone())`;
      unpack=`let .${tag}(v) = x else { ${bad} }\nv.clone()`;
    }else if(t.tag==="Record"){
      c.type=`Row${id}`;
      const fields=[];
      function row(r){
        for(const p of r.parts){
          if(p.tag==="Record"){row(p);continue;}
          if(p.tag!=="Field") throw Error(`${at}: unsupported open record`);
          const [k,v]=p.parts;
          fields.push({key:k.tag,name:ident(k.tag.slice(1),at),...codec(v,at)});
        }
      }
      row(t);
      declarations.push(`pub struct ${c.type} { ${fields.map(f=>`pub ${f.name}: ${f.type}`).join(", ")} }`);
      pack=`let fields: Map<str, Item> = Map.new()\n`+
        fields.map(f=>`fields.insert("${f.key}", ${f.pack}(x.${f.name}))`).join("\n")+`\n.Record(fields)`;
      unpack=`let .Record(fields) = materialize(pool, x) else { ${bad} }\n`+
        fields.map((f,i)=>`let .Some(v${i}) = fields.lookup("${f.key}") else { ${bad} }`).join("\n")+
        `\n${c.type} { ${fields.map((f,i)=>`${f.name}: ${f.unpack}(pool, v${i})?`).join(", ")} }`;
    }else if(t.tag==="Vector"||t.tag==="Optional"){
      const inner=codec(t.parts[0],at);
      if(t.tag==="Vector"){
        c.type=`Vec<${inner.type}>`;
        pack=`let out: Vec<Item> = []\nfor v in x { out.push(${inner.pack}(v)) }\n.Vector(out)`;
        unpack=`let .Vector(values) = materialize(pool, x) else { ${bad} }
let out: ${c.type} = []
for v in values { out.push(${inner.unpack}(pool, v)?) }
out`;
      }else{
        c.type=`Option<${inner.type}>`;
        pack=`if x is .Some(v) { return tagged("Some", [${inner.pack}(v)]) }\nabsent()`;
        unpack=`let .Tagged(t) = x else { ${bad} }
if t.key == "None" { return .None }
if t.key != "Some" || t.values.len() != 1 { ${bad} }
.Some(${inner.unpack}(pool, t.values[0])?)`;
      }
    }else throw Error(`${at}: unsupported public type ${t.tag}`);
    declarations.push(`priv fn ${c.pack}(x: ${c.type}) -> Item {\n${pack}\n}
priv fn ${c.unpack}(pool: Vec<Version>, x: Item) -> ${c.type} fails { Problem } {\n${unpack}\n}`);
    return c;
  }
  return {codec,declarations};
}

export function library(doc){
  const graph=coreGraph(doc), root=doc.modules.at(-1);
  const namespace=ident(basename(root.path,".lisp"),root.path);
  const rows=[], ids=new Map(), defs=new Map();
  function append(id,kind=""){
    if(ids.has(id)) return ids.get(id);
    const n=graph.get(id);
    if(n.type && ["Action","SyntaxOp","Quote","Schema","Entry","Reference"].includes(n.tag))
      throw Error(`${n.at}: unsupported ${n.tag} in pure library`);
    const children=n.children.map(c=>append(c));
    const slot=rows.length;
    ids.set(id,slot);
    rows.push({tag:n.tag,text:n.text,at:n.at,optional:n.optional,kind,children,
      ty:n.type?.tag??"",parts:n.type?.parts.map(p=>p.tag)??[]});
    return slot;
  }
  let constants=false;
  for(const s of doc.steps){
    const n=graph.get(s.id);
    if(!["Define","Signature","TypeDecl"].includes(s.kind)) throw Error(`${n.at}: unsupported ${s.kind} in library`);
    const slot=append(s.id,s.kind);
    if(s.kind==="Define"){
      const lambda=graph.get(n.children[2]).tag==="Lambda";
      constants ||= !lambda;
      defs.set(graph.get(n.children[1]).text,{n,slot,lambda});
    }
  }
  const {codec,declarations}=boundary();
  const exports=[];
  for(const [name,key] of Object.entries(root.exports)){
    const def=defs.get(key);
    if(!def) continue; // compile-time names (forms and types)
    const {n,slot,lambda}=def;
    if(!lambda||n.type.tag!=="->") throw Error(`${n.at}: unsupported non-function export ${name}`);
    const args=n.type.parts.map(t=>codec(t,n.at)), result=args.pop();
    const params=args.map((c,i)=>`a${i}: ${c.type}`);
    const actual=args.map((c,i)=>`${c.pack}(a${i})`);
    if(constants) actual.push("values");
    actual.push("0","cancel","mut budget");
    const label=ident(name,n.at);
    exports.push(`pub fn ${label}(${params.join(", ")}) -> ${result.type} fails { Problem } {
    ${label}_with_limits(${[...args.map((_,i)=>`a${i}`),".None"].join(", ")})?
}
pub fn ${label}_with_limits(${[...params,"limits: Option<Limits>"].join(", ")}) -> ${result.type} fails { Problem } {
    let budget = Budget { limits: limits.clone() ?? Limits {}, metered: limits.is_some() }
    let cancel = Atomic.new<bool>(false)
    let ${constants?"values":"_"} = initialize(cancel, mut budget)?
    let output = f${slot}(${actual.join(", ")})?
    ${result.unpack}(budget.versions, output)?
}`);
  }
  if(!exports.length) throw Error(`${root.path}: no callable exports`);
  const source=execFileSync("./forma",["emit-blood-library"],{input:JSON.stringify(rows),encoding:"utf8",maxBuffer:32<<20});
  return [source.replace("namespace compiled",`namespace compiled.${namespace}`),
    ...declarations,...exports].join("\n\n");
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{process.stdout.write(library(JSON.parse(readFileSync(0,"utf8"))));}
  catch(e){console.error(e.message);process.exitCode=1;}
}
