import {instance} from "../instance.ts";

// A pure, unmetered fast path. The ordinary emitter still compiles the
// entire graph and owns diagnostics. If a branch needs the boxed runtime
// or a checked operation fails, retry the pure entry there.
class Boxed extends Error {}
const fallback='fail Problem { message: "use checked runtime" }';
const local=n=>`v${n.binding??n.id}`;
const owned=(ty,s)=>["i64","bool"].includes(ty)?s:`(${s}).clone()`;
const join=xs=>xs.join(", ");
function literal(s){
  if(/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s)) throw new Boxed();
  return JSON.stringify(s).replaceAll("$",()=> "$$");
}

export function directEmitter(graph,defs,codec,ident,constants){
  const kids=n=>n.children.map(i=>graph.get(i));
  const byId=new Map([...defs.values()].map(d=>[d.n.children[1],d]));
  const functions=new Map();
  // Only bypass eager initialization if every initializer is total.
  // Bound the syntax depth and accept constructor bodies with parameter
  // references only. A call that could fail must still run in source order.
  function total(n,params=new Set(),depth=0){
    if(depth>32) return false;
    const xs=kids(n);
    const child=p=>total(p,params,depth+1);
    switch(n.tag){
      case "Text":case "Number":case "Boolean":return true;
      case "Lookup":return params.has(n.binding);
      case "Record":return xs.every((p,i)=>!(i%2)||child(p));
      case "Vector":return xs.every(child);
      case "Call":{
        const [op,...args]=xs;
        if(op.binding===undefined) return op.text==="text-chars"&&args[0]?.tag==="Text";
        const d=byId.get(op.binding);
        if(!d?.lambda||params.size) return false;
        const [,formals,body]=kids(kids(d.n)[2]);
        return body.tag==="Record"&&args.every(child)&&
          total(body,new Set(kids(formals).map(p=>p.id)),depth+1);
      }
      default:return false;
    }
  }
  const initialize=constants&&[...defs.values()].some(d=>!d.lambda&&!total(kids(d.n)[2]));
  function supported(t){
    if(!t) return false;
    if(t.tag==="Record") return t.parts.every(p=>p.tag==="Record"?supported(p):
      p.tag==="Field"&&supported(p.parts[1]));
    if(t.tag==="Vector") return supported(t.parts[0]);
    return ["String","Int","Bool"].includes(t.tag);
  }
  const ty=(t,n)=>{
    if(!supported(t)) throw new Boxed();
    return codec(t,n.at).type;
  };
  const resolve=(def,t,n)=>instance(def.n.type,t,reason=>{throw Error(`${n.at}: ${reason}`);});
  function compile(def,sig){
    const lambda=kids(def.n)[2], [,parameters,body]=kids(lambda);
    const args=kids(parameters), types=sig.parts.map(t=>ty(t,def.n)), out=types.pop();
    const key=`${def.slot}:${join(types)}:${out}`;
    if(functions.has(key)) return functions.get(key).name;
    if(functions.size>=256) throw new Boxed();
    const name=`typed${def.slot}_${functions.size}`, entry={name};
    functions.set(key,entry);
    const params=args.map((p,i)=>`${local(p)}: ${types[i]}`);
    if(initialize) params.push("values: Map<u64, Item>");
    params.push("depth: u64","mut budget: Budget");
    const apply=resolve(def,sig,def.n);
    let deepest=0;
    function expr(n,level,subst){
      deepest=Math.max(deepest,level);
      const xs=kids(n), [op,a,b,c]=xs;
      const type=p=>ty(subst(p.type),p);
      const sub=p=>expr(p,level+1,subst);
      function call(target,values,extra=1){
        const next=[...(initialize?["values"]:[]),`depth + ${level+extra}`,"mut budget"];
        const d=byId.get(target.binding);
        if(!d?.lambda) throw new Boxed();
        return `${compile(d,subst(target.type))}(${join([...values,...next])})?`;
      }
      switch(n.tag){
        case "Number":return `integer(${BigInt(n.text)})`;
        case "Text":return literal(n.text.slice(1));
        case "Boolean":return n.text==="true"?"true":"false";
        case "Lookup":{
          const global=byId.get(n.binding);
          if(!global){
            if(n.binding===undefined) throw new Boxed();
            return owned(type(n),local(n));
          }
          if(global.lambda) throw new Boxed();
          if(!initialize) return expr(kids(global.n)[2],level+1,t=>t);
          const result=codec(subst(n.type),n.at);
          return `{ let item = constant(values, ${global.slot}, mut budget, ${literal(n.at)})?\n${result.unpack}(budget.versions, item)? }`;
        }
        case "Vector":return `{ let items${n.id}: ${type(n)} = [${join(xs.map(sub))}]\nitems${n.id} }`;
        case "Record":{
          if(n.optional.length) throw new Boxed();
          const fields=[];
          for(let i=0;i<xs.length;i+=2) fields.push(`${ident(xs[i].text.slice(1),n.at)}: ${sub(xs[i+1])}`);
          return `${type(n)} { ${join(fields)} }`;
        }
        case "Let":{
          const pairs=kids(a), bindings=[];
          for(let i=0;i<pairs.length;i+=2)
            bindings.push(`let ${local(pairs[i])}: ${type(pairs[i])} = ${sub(pairs[i+1])}`);
          return `{ ${bindings.join("\n")}\n${sub(b)} }`;
        }
        case "If":{
          const arm=p=>{
            try{return sub(p);}
            catch(e){if(e instanceof Boxed) return fallback;throw e;}
          };
          const yes=arm(b),no=arm(c);
          if(yes===fallback&&no===fallback) throw new Boxed();
          return `(if ${sub(a)} { ${yes} } else { ${no} })`;
        }
        case "Call":break;
        default:throw new Boxed();
      }
      if(op.binding!==undefined) return call(op,xs.slice(1).map(sub));
      const id=n.id;
      switch(op.text){
        case "get":{
          if(b.tag!=="Keyword") throw new Boxed();
          const base=a.tag==="Lookup"&&!byId.has(a.binding)?local(a):`(${sub(a)})`;
          return owned(type(n),`${base}.${ident(b.text.slice(1),n.at)}`);
        }
        case "not":return `(!(${sub(a)}))`;
        case "=":case "<":case ">":case "<=":case ">=":
          if(!["i64","str","bool"].includes(type(a))) throw new Boxed();
          return `((${sub(a)}) ${op.text==="="?"==":op.text} (${sub(b)}))`;
        case "+":case "-":case "*":{
          const method={"+":"add","-":"sub","*":"mul"}[op.text];
          return `{ let r${id}: Option<i64> = try (${sub(a)}).checked_${method}(${sub(b)})
let .Some(x${id}) = r${id} else { ${fallback} }
x${id} }`;
        }
        case "count":
          if(subst(a.type).tag!=="Vector") throw new Boxed();
          return `(${sub(a)}).len().to_i64()`;
        case "first":return `{ let xs${id} = ${sub(a)}
if xs${id}.len() == 0 { ${fallback} }
${owned(type(n),`xs${id}[0]`)} }`;
        case "conj":return `{ let out${id} = ${sub(a)}\nout${id}.push(${sub(b)})\nout${id} }`;
        case "map":case "filter":case "reduce":{
          const reduce=op.text==="reduce", filter=op.text==="filter";
          const prefix=[], out=`out${id}`, element=`element${id}`;
          const actual=reduce?[out,element]:[element];
          let callback=a, callbackSubst=subst;
          // Inline a known closure factory once outside the loop. Its
          // parameter IDs remain distinct from the callback's parameters.
          if(a.tag==="Call"){
            const [factory,...captures]=kids(a), d=byId.get(factory.binding);
            if(!d?.lambda) throw new Boxed();
            const [,params,result]=kids(kids(d.n)[2]);
            if(result.tag!=="Lambda") throw new Boxed();
            callbackSubst=resolve(d,subst(factory.type),factory);
            kids(params).forEach((p,i)=>prefix.push(`let ${local(p)} = ${expr(captures[i],level+2,subst)}`));
            callback=result;
          }
          let value;
          if(callback.tag==="Lambda"){
            const [,params,result]=kids(callback);
            const bindings=kids(params).map((p,i)=>`let ${local(p)} = ${owned(ty(callbackSubst(p.type),p),actual[i])}`);
            value=`{ ${bindings.join("\n")}\n${expr(result,level+3,callbackSubst)} }`;
          }else value=call(callback,actual,3);
          return `{ ${prefix.join("\n")}
let ${out}: ${type(n)} = ${reduce?sub(b):"[]"}
let xs${id} = ${sub(reduce?c:b)}
for ${element} in xs${id} {
${reduce?`${out} = ${value}`:filter?`if ${value} { ${out}.push(${element}.clone()) }`:`${out}.push(${value})`}
}
${out} }`;
        }
        default:throw new Boxed();
      }
    }
    let code;
    try{code=expr(body,0,apply);}
    catch(e){if(!(e instanceof Boxed)) throw e;code=fallback;}
    entry.source=`priv fn ${name}(${join(params)}) -> ${out} fails { Problem } {
if depth + ${deepest+3} > 128 { ${fallback} }
${code}
}`;
    return name;
  }
  return {initialize,compile:(def,sig)=>sig.parts.every(supported)?compile(def,sig):null,
    sources:()=>[...functions.values()].map(f=>f.source)};
}
