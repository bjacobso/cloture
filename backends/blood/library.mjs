import {spawnSync} from "node:child_process";
import {closeSync,mkdtempSync,openSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import {pathToFileURL} from "node:url";
import {coreGraph} from "../../bench/core-graph.mjs";
import {directEmitter} from "./direct.mjs";

// Give the blocking reader a definite EOF even for graphs larger than a pipe.
function emit(rows){
  const dir=mkdtempSync(join(tmpdir(),"forma-library-"));
  try{
    const path=join(dir,"rows.json");
    writeFileSync(path,JSON.stringify(rows),{mode:0o600});
    const fd=openSync(path,"r");
    try{
      const out=spawnSync("./forma",["emit-blood-library"],{
        stdio:[fd,"pipe","pipe"],encoding:"utf8",maxBuffer:32<<20,timeout:30000
      });
      if(out.status!==0) throw out.error??Error(out.stderr.trim()||`emitter terminated: ${out.signal}`);
      return out.stdout;
    }finally{closeSync(fd);}
  }finally{rmSync(dir,{recursive:true,force:true});}
}

function ident(s,at){
  const id=s.replaceAll("-","_").replace(/\?$/,"_p");
  if(!/^[A-Za-z][A-Za-z0-9_]*$/.test(id)) throw Error(`${at}: unsupported Blood identifier ${s}`);
  return id;
}

// A Forma record label may be a Blood keyword. Raw identifiers keep
// the field's spelling for both host code and derived JSON codecs.
const fieldIdent=(s,at)=>`r#${ident(s,at)}`;

// Use the same internal Item representation as standalone code, but
// copy across the host boundary before dropping the call's version pool.
function boundary(families,jsonRows,canonical){
  const types=new Map(), declarations=[];
  function layout(t){
    const parts=t.parts.map(layout);
    if(t.tag!=="Record") return {tag:t.tag,parts};
    const fields=parts.flatMap(f=>f.tag==="Record"?f.parts:[f]);
    fields.sort((a,b)=>a.parts[0]?.tag<b.parts[0]?.tag?-1:a.parts[0]?.tag>b.parts[0]?.tag?1:0);
    return {tag:t.tag,parts:fields};
  }
  function codec(t,at,vectors=0){
    const key=JSON.stringify(canonical?layout(t):t);
    if(types.has(key)){
      const known=types.get(key);
      if(!known.type||known.active!==undefined&&vectors<=known.active)
        throw Error(`${at}: recursive boundary ${t.tag} needs vector indirection`);
      return known;
    }
    const id=types.size;
    const c={pack:`pack${id}`,unpack:`unpack${id}`,active:vectors};
    types.set(key,c);
    const scalar=new Map([["String",["str","Text"]],["Symbol",["str","Symbol"]],
      ["Int",["i64","Int"]],["Bool",["bool","Bool"]]]).get(t.tag);
    const bad=`fail Problem { message: "invalid library value ${id}" }`;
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
          fields.push({key:k.tag,name:fieldIdent(k.tag.slice(1),at),...codec(v,at,vectors)});
        }
      }
      row(t);
      declarations.push(`${jsonRows?"@derive(std.Json)\n":""}pub struct ${c.type} { ${fields.map(f=>`pub ${f.name}: ${f.type}`).join(", ")} }`);
      pack=`let fields: Map<str, Item> = Map.new()\n`+
        fields.map(f=>`fields.insert("${f.key}", ${f.pack}(x.${f.name}))`).join("\n")+`\n.Record(fields)`;
      unpack=`let .Record(fields) = materialize(pool, x) else { ${bad} }\n`+
        fields.map((f,i)=>`let .Some(v${i}) = fields.lookup("${f.key}") else { ${bad} }`).join("\n")+
        `\n${c.type} { ${fields.map((f,i)=>`${f.name}: ${f.unpack}(pool, v${i})?`).join(", ")} }`;
    }else if(t.tag==="Vector"||t.tag==="Optional"){
      const inner=codec(t.parts[0],at,vectors+(t.tag==="Vector"?1:0));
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
    }else if(families.has(t.tag)){
      if(t.parts.length) throw Error(`${at}: unsupported indexed boundary ${t.tag}`);
      c.type=ident(t.tag,at);
      const variants=families.get(t.tag).map(({label,parts})=>({
        label,tag:ident(label,at),args:parts.map(p=>codec(p,at,vectors))
      }));
      const pattern=(v,render)=>v.args.length?`(${v.args.map(render).join(", ")})`:"";
      declarations.push(`pub enum ${c.type} { ${variants.map(v=>v.tag+pattern(v,a=>a.type)).join(", ")} }`);
      pack=`match x {\n${variants.map(v=>`.${v.tag}${pattern(v,(_,i)=>`v${i}`)} => tagged("${v.label}", [${v.args.map((a,i)=>`${a.pack}(v${i})`).join(", ")}])`).join(",\n")}\n}`;
      unpack=`let .Tagged(t) = x else { ${bad} }\n`+
        variants.map(v=>`if t.key == "${v.label}" && t.values.len() == ${v.args.length} { return .${v.tag}${pattern(v,(a,i)=>`${a.unpack}(pool, t.values[${i}])?`)} }`).join("\n")+`\n${bad}`;
    }else throw Error(`${at}: unsupported public type ${t.tag}`);
    delete c.active;
    declarations.push(`priv fn ${c.pack}(x: ${c.type}) -> Item {\n${pack}\n}
priv fn ${c.unpack}(pool: Vec<Version>, x: Item) -> ${c.type} fails { Problem } {\n${unpack}\n}`);
    return c;
  }
  return {codec,declarations};
}

// Host-selected instantiation in order of first occurrence, with an
// explicit row tail. Never infer a substitution from example values.
function specialize(type,slots,at){
  const vars=new Map();
  function subst(t,row=false){
    if(t.tag==="var"){
      if(!vars.has(t.variable)){
        const choice=slots[vars.size];
        if(!choice) throw Error(`${at}: missing type argument ${vars.size}`);
        const scalar=tag=>{
          if(!["Int","Bool","String"].includes(tag)) throw Error(`${at}: unsupported type argument`);
          return {tag,parts:[]};
        };
        if(row && (typeof choice!=="object"||Array.isArray(choice))) throw Error(`${at}: expected row tail`);
        vars.set(t.variable,row?{tag:"Record",parts:Object.entries(choice).map(([key,v])=>({
          tag:"Field",parts:[{tag:`:${key}`,parts:[]},scalar(v)]}))}:scalar(choice));
      }
      return vars.get(t.variable);
    }
    const parts=t.parts.map(p=>subst(p,t.tag==="Record"));
    if(t.tag!=="Record") return {tag:t.tag,parts};
    const fields=parts.flatMap(p=>p.tag==="Record"?p.parts:[p]);
    if(new Set(fields.map(f=>f.parts[0].tag)).size!==fields.length) throw Error(`${at}: duplicate row field`);
    return {tag:t.tag,parts:fields};
  }
  const result=subst(type);
  if(vars.size!==slots.length) throw Error(`${at}: excess type arguments`);
  return result;
}

export function library(doc,specializations={},observe=false,{jsonRows=false,direct=[]}={}){
  const graph=coreGraph(doc), root=doc.modules.at(-1);
  const namespace=ident(basename(root.path,".lisp"),root.path);
  const rows=[], ids=new Map(), defs=new Map(), families=new Map();
  function append(id,kind=""){
    if(ids.has(id)) return ids.get(id);
    const n=graph.get(id);
    if(!observe&&n.type?.tag==="Variadic") throw Error(`${n.at}: unsupported variadic library function`);
    if(n.type && ((!observe&&n.tag==="Action")||["SyntaxOp","Quote","Schema","Entry","Reference"].includes(n.tag)))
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
    // An imported module can end with a reference to an already initialized value.
    if(!observe&&s.kind==="Expression"&&n.tag==="Lookup"&&n.binding!==undefined&&
       defs.get(n.text)?.n.children[1]===n.binding) continue;
    if(!observe&&!["Define","Signature","TypeDecl"].includes(s.kind)) throw Error(`${n.at}: unsupported ${s.kind} in library`);
    const slot=append(s.id,s.kind);
    if(s.kind==="TypeDecl"){
      const body=graph.get(n.children[2]);
      if(graph.get(body.children[0])?.text==="Tagged"){
        const variants=body.children.slice(1).map(i=>{
          const v=graph.get(i);
          return {label:v.children.length?graph.get(v.children[0]).text:v.text,parts:v.type.parts.slice(0,-1)};
        });
        families.set(graph.get(n.children[1]).text,variants);
      }
    }
    if(s.kind==="Define"){
      const lambda=graph.get(n.children[2]).tag==="Lambda";
      constants ||= !lambda;
      defs.set(graph.get(n.children[1]).text,{n,slot,lambda});
    }
  }
  const {codec,declarations}=boundary(families,jsonRows,direct.length>0);
  const fast=directEmitter(graph,defs,codec,fieldIdent,constants);
  let binary=false;
  const exports=[];
  for(const [name,key] of Object.entries(observe?{}:root.exports)){
    const def=defs.get(key);
    if(!def) continue; // compile-time names (forms and types)
    const {n,slot,lambda}=def;
    if(!lambda||n.type.tag!=="->") throw Error(`${n.at}: unsupported non-function export ${name}`);
    const signature=specialize(n.type,Object.hasOwn(specializations,name)?specializations[name]:[],n.at);
    const args=signature.parts.slice(0,-1).map(t=>{
      if(t.tag==="->"&&t.parts.length===3&&t.parts.every(p=>p.tag==="Int")){
        binary=true;
        return {type:"IntBinary",pack:"pack_binary"};
      }
      return codec(t,n.at);
    });
    const result=codec(signature.parts.at(-1),n.at);
    const params=args.map((c,i)=>`a${i}: ${c.type}`);
    const actual=args.map((c,i)=>`${c.pack}(a${i})`);
    if(constants) actual.push("values");
    actual.push("0","cancel","mut budget");
    const label=ident(name,n.at);
    let plain=`${label}_with_limits(${[...args.map((_,i)=>`a${i}`),".None"].join(", ")})?`;
    const target=direct.includes(name)&&fast.compile(def,signature);
    if(target){
      const inputs=[...args.map((_,i)=>`a${i}`),...(fast.initialize?["values"]:[]),"0","mut budget"];
      plain=`let budget = Budget { limits: Limits {} }
    ${fast.initialize?"let values = initialize(Atomic.new<bool>(false), mut budget)?":""}
    let attempt = try ${target}(${inputs.join(", ")})
    if attempt is .Ok(result) { return result }
    ${plain}`;
    }
    exports.push(`pub fn ${label}(${params.join(", ")}) -> ${result.type} fails { Problem } {
    ${plain}
}
pub fn ${label}_with_limits(${[...params,"limits: Option<Limits>"].join(", ")}) -> ${result.type} fails { Problem } {
    let budget = Budget { limits: limits.clone() ?? Limits {}, metered: limits.is_some() }
    let cancel = Atomic.new<bool>(false)
    let ${constants?"values":"_"} = initialize(cancel, mut budget)?
    let output = f${slot}(${actual.join(", ")})?
    ${result.unpack}(budget.versions, output)?
}`);
  }
  if(!exports.length&&!observe) throw Error(`${root.path}: no callable exports`);
  if(observe&&doc.steps.at(-1)?.kind!=="Expression") throw Error(`${root.path}: missing result expression`);
  if(binary) declarations.push(`pub enum IntBinary { Add, Subtract, Multiply, Divide }
priv fn pack_binary(op: IntBinary) -> Item {
    match op {
        .Add => primitive(0, "+"), .Subtract => primitive(1, "-"),
        .Multiply => primitive(2, "*"), .Divide => primitive(3, "quot")
    }
}`);
  const source=emit(rows);
  return [source.replace("namespace compiled",`namespace compiled.${namespace}`),
    ...declarations,...fast.sources(),...exports].join("\n\n");
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{process.stdout.write(library(JSON.parse(readFileSync(0,"utf8")),
    process.argv[2]?JSON.parse(readFileSync(process.argv[2],"utf8")):{}));}
  catch(e){console.error(e.message);process.exitCode=1;}
}
