import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {format} from "prettier";
import {instance} from "../instance.ts";

type Ty={tag:string,parts:Ty[],variable?:number};
type Node={id:number,at:string,tag:string,text:string,type:Ty|null,children:number[],optional:string[],binding?:number};
type Document={format:string,nodes:Node[],steps:{kind:string,id:number}[],modules:{exports:Record<string,string>}[]};
const q=(s:string)=>JSON.stringify(s);
function reject(n:Node,what:string):never{throw Error(`${n.at}: unsupported Effect target: ${what}`);}
function identifier(s:string,n:Node){
  const id=s.replaceAll("-","_").replace(/\?$/,"_p");
  return /^[a-zA-Z][a-zA-Z0-9_]*$/.test(id)?id:reject(n,s);
}
// Keep the checked module identity in nominal references. A dollar sign
// cannot occur in an ordinary emitted identifier. Tags remain data strings.
function familyName(s:string,n:Node){
  const imported=/^M#(\d+)\/(.+)$/.exec(s);
  return imported?`$M${imported[1]}_${identifier(imported[2],n)}`:identifier(s,n);
}

export function generate(doc:Document,library:boolean|"suite"=false):string{
  if(doc.format!=="forma-core/v1") throw Error("expected forma-core/v1");
  const nodes=new Map(doc.nodes.map(n=>[n.id,n]));
  function node(id:number){
    const n=nodes.get(id);
    if(!n) throw Error(`missing core node ${id}`);
    return n;
  }
  const children=(n:Node)=>n.children.map(node);
  let specialize=(t:Ty)=>t;
  const ty=(n:Node)=>specialize(n.type??reject(n,"missing type"));
  const declarations:string[]=[], code:string[]=[];
  const aliases=new Map<string,string>(), records=new Map<string,string>();
  const errors=new Set<string>(), tagged=new Set<string>();
  const needsSchema=new Set<string>();
  const operations=new Map<string,{service:string,key:string,type:Ty}>();
  const ctors=new Map<string,{type:string,fields:Ty[],site:Node}>();
  const helpers=new Set<string>();
  const local=(n:Node)=>`v${n.binding??n.id}`;
  function fields(t:Ty,n:Node):[string,Ty][]{
    return t.parts.flatMap((f):[string,Ty][]=>{
      if(f.tag==="Record") return fields(f,n);
      if(f.tag!=="Field") reject(n,"open record");
      return [[f.parts[0].tag.slice(1),f.parts[1]]];
    });
  }
  function schema(t:Ty,n:Node):string{
    const [a]=t.parts;
    switch(t.tag){
      case "Int":return "Schema.BigInt";
      case "Symbol":case "String":case "Bool":case "Unit":return `Schema.${t.tag==="Bool"?"Boolean":t.tag==="Unit"?"Null":"String"}`;
      case "Vector":return `Schema.Array(${schema(a,n)})`;
      case "Optional":return `Schema.Option(${schema(a,n)})`;
      case "Nullable":return `Schema.NullOr(${schema(a,n)})`;
      case "Record":{
        const shape=fields(t,n).map(([k,v])=>`${q(k)}: ${schema(v,n)}`).join(", ");
        const existing=records.get(shape);
        if(existing) return existing;
        const name=`Row${records.size}`;
        records.set(shape,name);
        declarations.push(`export const ${name} = Schema.Struct({ ${shape} });\nexport type ${name} = typeof ${name}.Type;`);
        return name;
      }
      default:
        if(!tagged.has(t.tag)||t.parts.length) reject(n,`schema ${t.tag}`);
        const name=familyName(t.tag,n);
        if(errors.has(t.tag)) return name;
        needsSchema.add(t.tag);
        return `Schema.suspend((): Schema.Schema<${name}> => ${name}Schema)`;
    }
  }
  function type(t:Ty,n:Node):string{
    const [a,b,c]=t.parts;
    switch(t.tag){
      case "Int":return "bigint";
      case "Symbol":case "String":return "string";
      case "Bool":return "boolean";
      case "Unit":return "null";
      case "Record":return schema(t,n);
      case "Vector":return `ReadonlyArray<${type(a,n)}>`;
      case "Optional":return `Option.Option<${type(a,n)}>`;
      case "Nullable":return `(${type(a,n)} | null)`;
      case "->":return `(${t.parts.slice(0,-1).map((p,i)=>`a${i}: ${type(p,n)}`).join(", ")}) => ${type(t.parts[t.parts.length-1],n)}`;
      case "Effect":{
        if(b?.tag!=="Errors"||c?.tag!=="Needs") reject(n,"open effects");
        const failures=b.parts.map(p=>errors.has(p.tag)?familyName(p.tag,n):reject(n,`error ${p.tag}`));
        const services=c.parts.map(p=>operations.get(p.tag)?.service??reject(n,`requirement ${p.tag}`));
        return `Effect.Effect<${type(a,n)}, ${failures.join(" | ")||"never"}, ${[...new Set(services)].join(" | ")||"never"}>`;
      }
      default:return tagged.has(t.tag)?familyName(t.tag,n):reject(n,`type ${t.tag}`);
    }
  }
  function declare(n:Node){
    const [,label,body]=children(n);
    const [head,...variants]=children(body);
    if(head?.text!=="Tagged") return;
    if(label.children.length) reject(n,"parameterized tagged type");
    const family=familyName(label.text,n);
    tagged.add(label.text);
    const union:string[]=[];
    for(const variant of variants){
      const key=children(variant)[0]?.text??variant.text;
      const args=ty(variant).parts.slice(0,-1);
      ctors.set(key,{type:label.text,fields:args,site:variant});
      if(key===label.text&&variants.length===1&&args.length===1){
        errors.add(label.text);
        declarations.push(`export class ${family} extends Schema.TaggedError<${family}>()(${q(key)}, { value: ${schema(args[0],n)} }) {}`);
        return;
      }
      const payload=args.map((p,i)=>`readonly p${i}: ${type(p,n)}`).join("; ");
      union.push(`{ readonly _tag: ${q(key)}; ${payload} }`);
    }
    declarations.push(`export type ${family} = ${union.join(" | ")};`);
  }
  function service(n:Node){
    const [,label,...decls]=children(n), service=identifier(label.text,n);
    const methods=decls.map(d=>{
      const [,key,spec]=children(d), sig=ty(spec);
      const op=`${label.text}.${key.text}`;
      operations.set(op,{service,key:key.text,type:sig});
      const result=sig.parts[sig.parts.length-1];
      const closed={...result,parts:[...result.parts.slice(0,2),{tag:"Needs",parts:[]}]};
      return `readonly ${q(key.text)}: ${type({...sig,parts:[...sig.parts.slice(0,-1),closed]},n)};`;
    });
    declarations.push(`export class ${service} extends Context.Service<${service}, { ${methods.join(" ")} }>()(${q(label.text)}) {}`);
  }
  function action(n:Node):string{
    const [op,a,b,c]=children(n);
    const x=op.text==="provide"||op.text==="handle"?"":expr(a);
    switch(op.text){
      case "succeed":return `Effect.succeed(${x})`;
      case "fail":return `Effect.fail(${x})`;
      case "run-effect":return `Effect.runSync(${x})`;
      case "F#bind":return `Effect.gen(function* () { const value = yield* ${x}; return yield* (${expr(b)})(value); })`;
      case "F#catch":return `Effect.catchTag(${x}, ${q(c.text)}, ${expr(b)})`;
      case "F#scope":return `Effect.uninterruptibleMask(restore => Effect.gen(function* () {
    const resource = yield* ${x};
    const body = yield* Effect.exit(restore((${expr(b)})(resource)));
    const release = yield* Effect.exit((${expr(c)})(resource));
    if (Exit.isFailure(body)) return yield* Effect.failCause(body.cause);
    if (Exit.isFailure(release)) return yield* Effect.failCause(release.cause);
    return body.value;
  }))`;
      case "provide":case "handle":{
        if(a.tag!=="Record") reject(a,"nonliteral provider");
        const providers=new Map<string,string[]>(), catches:string[]=[];
        const xs=children(a);
        let inner=expr(b);
        for(let i=0;i<xs.length;i+=2){
          const key=xs[i].text.slice(1), fn=xs[i+1], method=operations.get(key);
          if(!method){
            if(!errors.has(key)) reject(n,key);
            catches.push(`${q(key)}, ${expr(fn)}`);
            continue;
          }
          const args=ty(fn).parts.slice(0,-1).map((_,i)=>`a${i}`);
          const callback=op.text==="provide"?`(${args.join(", ")}) => Effect.sync(() => (${expr(fn)})(${args.join(", ")}))`:expr(fn);
          const group=providers.get(method.service)??[];
          group.push(`${q(method.key)}: ${callback}`);
          providers.set(method.service,group);
        }
        for(const [svc,methods] of providers){
          if(methods.length!==[...operations.values()].filter(m=>m.service===svc).length) reject(n,"partial service");
          inner=`Effect.provideService(${inner}, ${svc}, ${svc}.of({ ${methods.join(", ")} }))`;
        }
        for(const handler of catches) inner=`Effect.catchTag(${inner}, ${handler})`;
        return inner;
      }
      default:return reject(n,op.text);
    }
  }
  // Effect compares identical references as equal. Forma closures compare
  // false even inside a shared collection, so inspect every payload first.
  function dataOnly(t:Ty,n:Node,seen=new Set<string>()):boolean{
    if(["String","Symbol","Int","Bool","Unit"].includes(t.tag)) return true;
    if(["Vector","Optional","Nullable"].includes(t.tag)) return dataOnly(t.parts[0],n,seen);
    if(t.tag==="Record") return fields(t,n).every(([,v])=>dataOnly(v,n,seen));
    if(!tagged.has(t.tag)||errors.has(t.tag)) return false;
    if(seen.has(t.tag)) return true;
    seen.add(t.tag);
    return [...ctors.values()].filter(c=>c.type===t.tag).every(c=>c.fields.every(v=>dataOnly(v,n,seen)));
  }
  function call(n:Node):string{
    const [op,...args]=children(n);
    const values=args.map((p,i)=>i===1&&["get","assoc"].includes(op.text)?"":expr(p)), [x,y,z]=values;
    const key=op.text, joined=values.join(", ");
    const ctor=ctors.get(key), method=operations.get(key);
    if(ctor){
      const name=familyName(ctor.type,n);
      if(errors.has(ctor.type)) return `new ${name}({ value: ${x} })`;
      return `((): ${name} => ({ _tag: ${q(key)}${values.map((v,i)=>`, p${i}: ${v}`).join("")} }))()`;
    }
    if(method) return `Effect.gen(function* () { const service = yield* ${method.service}; return yield* service[${q(method.key)}](${joined}); })`;
    if(op.binding!==undefined||op.children.length) return `(${expr(op)})(${joined})`;
    switch(key){
      case "+":case "-":case "*":case "quot":
        helpers.add("int");return `int((${x}) ${key==="quot"?"/":key} (${y}))`;
      case "<":case "<=":case ">":case ">=":return `((${x}) ${key} (${y}))`;
      case "=":
        if(ty(args[0]).tag==="Vector"&&["String","Int","Bool","Unit"].includes(ty(args[0]).parts[0].tag)){
          helpers.add("vectorEqual");
          return `vectorEqual(${x}, ${y})`;
        }
        if(["String","Int","Bool","Unit"].includes(ty(args[0]).tag)) return `Object.is(${x}, ${y})`;
        if(!dataOnly(ty(args[0]),n)) reject(n,"structural equality");
        return `Equal.equals(${x}, ${y})`;
      case "not":return `!(${x})`;
      case "Some":return `Option.some(${x})`;
      case "nullable-or":return `fallback(${x}, ${y})`;
      case "get":case "assoc":{
        if(args[1].tag!=="Keyword") reject(n,"dynamic field");
        const field=q(args[1].text.slice(1));
        return key==="get"?`(${x})[${field}]`:`({ ...${x}, ${field}: ${z} })`;
      }
      case "str":
        if(args.some(a=>!["String","Int","Bool"].includes(ty(a).tag))) reject(n,"str operand");
        return `(String(${x}) + String(${y}))`;
      case "text-chars":return `Array.from(${x})`;
      case "text-concat":return `(${x}).join("")`;
      case "sha256":helpers.add("sha256");return `sha256(${x})`;
      case "sha256-bytes":helpers.add("sha256-bytes");return `sha256Bytes(${x})`;
      case "inflate-raw":helpers.add("inflate-raw");return `inflateRaw(${x}, ${y})`;
      case "crc32":helpers.add("crc32");return `crc32Bytes(${x})`;
      case "canonical-number?":helpers.add(key);return `canonicalNumber(${x})`;
      case "scalar-code":case "scalar-text":
        helpers.add(key);
        return `${key==="scalar-code"?"scalarCode":"scalarText"}(${x})`;
      case "nth":case "first":
        helpers.add("nth");
        return `nth(${x}, ${key==="first"?"0n":y})`;
      case "reduce":return `(${z}).reduce(${x}, ${y})`;
      case "conj":return `[...${x}, ${y}]`;
      case "concat":return `[...(${x}), ...(${y})]`;
      case "reverse":return `[...${x}].reverse()`;
      case "count":return `BigInt((${x}).length)`;
      case "map":case "filter":return `(${y}).${key}(${x})`;
      default:return reject(n,key);
    }
  }
  function expr(n:Node):string{
    const xs=children(n), [,a,b,c]=xs;
    switch(n.tag){
      case "Number":if(!/^-?\d+$/.test(n.text)) reject(n,"Float");return `${BigInt(n.text)}n`;
      case "Boolean":return n.text==="true"?"true":"false";
      case "Text":return q(n.text.slice(1));
      case "Symbol":return q(a.text);
      case "Unit":return "null";
      case "Lookup":
        if(ctors.has(n.text)||operations.has(n.text)) reject(n,"first-class constructor or operation");
        if(n.binding!==undefined) return library&&definitions.has(n.binding)?use(n.binding,ty(n),n):local(n);
        if(["+","-","*","quot"].includes(n.text)){
          helpers.add("int");
          return `((x: bigint, y: bigint) => int(x ${n.text==="quot"?"/":n.text} y))`;
        }
        if(n.text==="text-chars") return "((text: string) => Array.from(text))";
        if(n.text==="text-concat") return '((parts: ReadonlyArray<string>) => parts.join(""))';
        if(n.text==="concat") return "(<T>(left: ReadonlyArray<T>, right: ReadonlyArray<T>) => [...left, ...right])";
        if(n.text==="sha256"){helpers.add("sha256");return "sha256";}
        if(n.text==="sha256-bytes"){helpers.add("sha256-bytes");return "sha256Bytes";}
        if(n.text==="inflate-raw"){helpers.add("inflate-raw");return "inflateRaw";}
        if(n.text==="crc32"){helpers.add("crc32");return "crc32Bytes";}
        if(n.text==="canonical-number?"){helpers.add(n.text);return "canonicalNumber";}
        if(n.text==="scalar-code"||n.text==="scalar-text"){
          helpers.add(n.text);
          return n.text==="scalar-code"?"scalarCode":"scalarText";
        }
        if(n.text==="None") return "Option.none()";
        return reject(n,n.text);
      case "Vector":return `[${xs.map(expr).join(", ")}]`;
      case "Record":{
        const values=new Map<string,string>();
        for(let i=0;i<xs.length;i+=2) values.set(xs[i].text,expr(xs[i+1]));
        for(const k of n.optional) values.set(k,values.has(k)?`Option.some(${values.get(k)})`:"Option.none()");
        const body=[...values].map(([k,v])=>`${q(k.slice(1))}: ${v}`).join(", ");
        return `${schema(ty(n),n)}.make({ ${body} })`;
      }
      case "Lambda":{
        const params=children(a).map(p=>`${local(p)}: ${type(ty(p),p)}`);
        return `((${params.join(", ")}): ${type(ty(b),b)} => (${expr(b)}))`;
      }
      case "If":return `(${expr(a)} ? ${expr(b)} : ${expr(c)})`;
      case "Let":{
        const pairs=children(a), lines=[];
        for(let i=0;i<pairs.length;i+=2) lines.push(`const ${local(pairs[i])} = ${expr(pairs[i+1])};`);
        return `(() => { ${lines.join(" ")} return ${expr(b)}; })()`;
      }
      case "Match":{
        const cases=[];
        for(let i=2;i<xs.length;i+=2){
          const [head,...names]=children(xs[i]), tag=head?.text??xs[i].text;
          const bind=names.map((p,j)=>`const ${local(p)} = item.${errors.has(tag)||tag==="Some"?"value":`p${j}`};`);
          cases.push(`${tag==="_"?"default":`case ${q(tag)}`}: { ${bind.join(" ")} return ${expr(xs[i+1])}; }`);
        }
        return `((item: ${type(ty(a),a)}) => { switch (item._tag) { ${cases.join(" ")} } })(${expr(a)})`;
      }
      case "Ascribe":return expr(a);
      case "Action":return action(n);
      case "Call":return call(n);
      default:return reject(n,n.tag);
    }
  }
  const definitions=new Map<number,Node>();
  const instances=new Map<number,Map<string,{name:string,body:string}>>();
  const exported=new Set(Object.values(doc.modules.at(-1)?.exports??{}));
  function use(id:number,actual:Ty,site:Node):string{
    const def=definitions.get(id)??reject(site,"missing definition");
    const variants=instances.get(id)??new Map<string,{name:string,body:string}>();
    instances.set(id,variants);
    const signature=type(actual,site);
    const known=variants.get(signature);
    if(known) return known.name;
    const value=children(def)[2];
    if(variants.size&&value.tag!=="Lambda") reject(site,"polymorphic eager value");
    if(variants.size>=64) reject(site,"too many function instances");
    const variant={name:`v${id}_${variants.size}`,body:""};
    variants.set(signature,variant);
    const saved=specialize;
    specialize=instance(def.type??reject(def,"missing definition type"),actual,reason=>reject(site,reason));
    try{variant.body=`const ${variant.name}: ${signature} = ${expr(value)};`;}
    finally{specialize=saved;}
    return variant.name;
  }
  if(library){
    const suite=library==="suite";
    const last=doc.steps.at(-1);
    if(suite&&last?.kind!=="Expression") throw Error("missing suite expression");
    for(const step of doc.steps){
      if(suite&&step===last) continue;
      const n=node(step.id);
      if(step.kind==="Define") definitions.set(children(n)[1].id,n);
      else if(step.kind==="Expression"&&n.tag==="Lookup"&&n.binding!==undefined&&definitions.has(n.binding)) continue;
      else if(step.kind==="TypeDecl") declare(n);
      else if(step.kind==="Service"&&!suite) service(n);
      else if(step.kind!=="Signature") reject(n,`${step.kind} in pure library`);
    }
    for(const [id,def] of definitions){
      const [,key,value]=children(def);
      if((!suite&&exported.has(key.text))||value.tag!=="Lambda")
        aliases.set(key.text,use(id,ty(def),def));
    }
    // Discover concrete instances used by the suite before emitting their bodies.
    const result=suite&&last?expr(node(last.id)):undefined;
    for(const id of definitions.keys()){
      for(const entry of instances.get(id)?.values()??[]) code.push(entry.body);
    }
    if(result!==undefined) code.push(`export const result = ${result};`);
    else if(![...exported].some(key=>aliases.has(key))) reject(node(doc.steps[0].id),"missing value exports");
  }else for(const [i,s] of doc.steps.entries()){
    const n=node(s.id), [,key,value]=children(n);
    switch(s.kind){
      case "Signature":break;
      case "TypeDecl":declare(n);break;
      case "Service":service(n);break;
      case "Define":
        aliases.set(key.text,local(key));
        code.push(`const ${local(key)}: ${type(ty(n),n)} = ${expr(value)};`);break;
      case "Expression":
        if(n.tag==="Lookup"&&n.binding===undefined&&n.type?.tag==="->") reject(n,"primitive display");
        code.push(`${i===doc.steps.length-1?"export const result = ":""}${expr(n)};`);break;
      default:reject(n,s.kind);
    }
  }
  for(const [name,key] of Object.entries(doc.modules.at(-1)?.exports??{})){
    if(aliases.has(key)) code.push(`export { ${aliases.get(key)} as ${identifier(name,node(doc.steps[0].id))} };`);
  }
  if(helpers.has("int")) declarations.push(`function int(n: bigint) { if (BigInt.asIntN(64, n) !== n) throw RangeError("integer overflow"); return n; }`);
  if(helpers.has("vectorEqual")) declarations.push(`function vectorEqual<T>(xs: ReadonlyArray<T>, ys: ReadonlyArray<T>): boolean {
    return xs.length === ys.length && xs.every((x, i) => Object.is(x, ys[i]));
  }`);
  if(helpers.has("nth")) declarations.push(`function nth<T>(xs: ReadonlyArray<T>, i: bigint): T { if (i < 0n || i >= BigInt(xs.length)) throw RangeError("index out of bounds"); return xs[Number(i)]; }`);
  if(code.some(s=>s.includes("fallback("))) declarations.push(`function fallback<T>(x: T | null, y: T): T { return x ?? y; }`);
  for(const family of needsSchema){
    const members=[...ctors].filter(([,c])=>c.type===family).map(([key,c])=>{
      const payload=c.fields.map((p,i)=>`p${i}: ${schema(p,c.site)}`);
      return `Schema.TaggedStruct(${q(key)}, { ${payload.join(", ")} })`;
    });
    const name=familyName(family,node(doc.steps[0].id));
    declarations.push(`export const ${name}Schema: Schema.Schema<${name}> = Schema.Union([${members.join(", ")}]);`);
  }
  if(helpers.has("scalar-code")) declarations.push(`function scalarCode(s: string): bigint {
    const n = s.codePointAt(0);
    return n === undefined || (n >= 55296 && n <= 57343) || s.length !== (n > 65535 ? 2 : 1) ? -1n : BigInt(n);
  }`);
  if(helpers.has("scalar-text")) declarations.push(`function scalarText(n: bigint): string {
    return n < 0n || n > 1114111n || (n >= 55296n && n <= 57343n) ? "" : String.fromCodePoint(Number(n));
  }`);
  if(helpers.has("canonical-number?")) declarations.push(`function canonicalNumber(s: string): boolean {
    return s.length <= 25 && Number.isFinite(Number(s)) && String(Number(s)) === s;
  }`);
  if(helpers.has("sha256")||helpers.has("sha256-bytes"))
    declarations.unshift(`import { createHash } from "node:crypto";`);
  if(helpers.has("sha256")) declarations.push(`function sha256(text: string): string {
      return createHash("sha256").update(text, "utf8").digest("hex");
    }`);
  if(helpers.has("sha256-bytes")) declarations.push(`function sha256Bytes(bytes: ReadonlyArray<bigint>): Option.Option<string> {
      if (bytes.some(n => n < 0n || n > 255n)) return Option.none();
      return Option.some(createHash("sha256").update(Uint8Array.from(bytes, Number)).digest("hex"));
    }`);
  if(helpers.has("crc32")) declarations.unshift(`import { crc32 as ieeeChecksum } from "node:zlib";
    function crc32Bytes(bytes: ReadonlyArray<bigint>): Option.Option<bigint> {
      if (bytes.some(n => n < 0n || n > 255n)) return Option.none();
      return Option.some(BigInt(ieeeChecksum(Uint8Array.from(bytes, Number))));
    }`);
  if(helpers.has("inflate-raw")) declarations.unshift(`import { inflateRawSync } from "node:zlib";
    function inflateRaw(limit: bigint, bytes: ReadonlyArray<bigint>): Option.Option<ReadonlyArray<bigint>> {
      if (limit < 0n || limit > 1048576n || bytes.length > 1048576 || bytes.some(n => n < 0n || n > 255n))
        return Option.none();
      try {
        const raw = inflateRawSync(Uint8Array.from(bytes, Number), {maxOutputLength: Number(limit) + 1});
        return raw.length > Number(limit) ? Option.none() : Option.some(Array.from(raw, BigInt));
      } catch { return Option.none(); }
    }`);
  const body=[...declarations,...code,""].join("\n");
  const imports=["Context","Effect","Equal","Exit","Option","Schema"].filter(k=>body.includes(`${k}.`));
  return imports.length?`import { ${imports.join(", ")} } from "effect";\n${body}`:body;
}

export const moduleText=(doc:Document,library=false)=>format(generate(doc,library),{parser:"typescript",printWidth:100});

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{process.stdout.write(await moduleText(JSON.parse(readFileSync(0,"utf8")),process.argv.includes("--library")));}
  catch(e){console.error(e instanceof Error?e.message:String(e));process.exitCode=1;}
}
