// Executable judgments for CORE.md. Arrays are compound syntax; a leading
// internal symbol distinguishes vector and record literals from calls.
const V = Symbol("vector"), R = Symbol("record");
function requireRule(ok, reason="mismatch") {
  if (!ok) throw Error(reason);
}
function read(source) {
  const tokens = source.match(/;[^\n]*|"(?:\\.|[^"\\])*"|[()[\]{}']|[^\s()[\]{}'";]+/g)
    ?.filter(t=>!t.startsWith(";")) ?? [];
  let i=0;
  function term() {
    const token=tokens[i++];
    requireRule(token && !")]}".includes(token),"unclosed");
    if (token==="'") return ["quote",term()];
    const end = ")]}"["([{".indexOf(token)];
    if (!end) return token;
    const items = token==="[" ? [V] : token==="{" ? [R] : [];
    while (tokens[i]!==end) items.push(term());
    i++;
    return items;
  }
  const items=[];
  while (i<tokens.length) items.push(term());
  return items;
}
const arity = (xs,n)=>requireRule(xs.length===n);
const entries = xs=>{
  requireRule(xs.length%2===0,"pairs");
  return Array.from({length:xs.length/2},(_,i)=>xs.slice(i*2,i*2+2));
};
function atom(x) {
  if (/^-?\d+$/.test(x)) return ["Int",integer(BigInt(x))];
  if (x==="true" || x==="false") return ["Bool",x==="true"];
  if (x==="nil") return ["Unit",null];
  if (x.startsWith('"')) return ["String",JSON.parse(x)];
  if (x.startsWith(":")) return [x,Symbol.for(x)];
}
function project(x) {
  const [base,...fields]=x.split(".");
  return fields.reduce((r,k)=>["get",r,":"+k],base);
}
function extend(env,key,value) {
  requireRule(!["+","-","*","quot","=","<","<=",">",">=","get","assoc","not","nth"].includes(key),"invalid-binding");
  return new Map(env).set(key,value);
}
function lookup(env,key) {
  requireRule(env.has(key),"unbound");
  return env.get(key);
}

// GEN and USE. Schemes quantify only variables absent from the environment.
class Variable {}
const fresh=()=>new Variable();
const root=t=>t instanceof Variable && t.link!==undefined ? root(t.link) : t;
function walk(t,visit) {
  t=root(t);
  if (t instanceof Variable) return visit(t);
  return Array.isArray(t) ? t.map(a=>walk(a,visit)) : t;
}
function free(t) {
  const vars=new Set();
  walk(t,v=>vars.add(v));
  return vars;
}
function generalize(env,t) {
  const vars=free(t);
  for (const scheme of env.values())
    for (const v of free(scheme.t)) if (!scheme.vars.has(v)) vars.delete(v);
  return {t,vars};
}
const mono=t=>({t,vars:new Set()});
function use({t,vars},rigid=false) {
  const subst=new Map([...vars].map(v=>[v,rigid ? Symbol() : fresh()]));
  return walk(t,v=>subst.get(v)??v);
}
const arrow=(...ts)=>["->",...ts], vector=t=>["Vector",t];
const row=(fields,tail="closed")=>["row",tail,...fields];
function fieldsOf(t) {
  const fields=new Map();
  while (root(t)?.[0]==="row") {
    const [,tail,...pairs]=root(t);
    for (const [k,v] of pairs) {
      requireRule(!fields.has(k),"duplicate field");
      fields.set(k,v);
    }
    t=tail;
  }
  return [fields,root(t)];
}
function unify(a,b) {
  a=root(a); b=root(b);
  if (a===b) return;
  if (a instanceof Variable) {
    requireRule(!free(b).has(a),"infinite-type");
    a.link=b;
    return;
  }
  if (b instanceof Variable) return unify(b,a);
  requireRule(Array.isArray(a) && Array.isArray(b) && a[0]===b[0]);
  if (a[0]==="row") {
    const [left,l]=fieldsOf(a), [right,r]=fieldsOf(b);
    for (const [k,t] of left) if (right.has(k)) {
      unify(t,right.get(k)); left.delete(k); right.delete(k);
    }
    if (!left.size && !right.size) return unify(l,r);
    requireRule(l!==r && (!left.size || r!=="closed") && (!right.size || l!=="closed"),"missing-field");
    const rest=fresh();
    unify(l,right.size ? row(right,rest) : rest);
    unify(r,left.size ? row(left,rest) : rest);
    return;
  }
  if (a[0]==="->" && a.at(-2)?.[0]==="rest" && b.at(-2)?.[0]!=="rest") {
    requireRule(b.length>=a.length-1,"arity");
    const extra=Array(b.length-a.length+1).fill(a.at(-2)[1]);
    return unify([...a.slice(0,-2),...extra,a.at(-1)],b);
  }
  arity(a,b.length);
  for (let i=1;i<a.length;i++) unify(a[i],b[i]);
}
function primitives() {
  const a=fresh(), b=fresh(), env=new Map();
  function add(names,t) {
    for (const name of names.split(" ")) env.set(name,generalize(new Map(),t));
  }
  add("+ - * quot",arrow("Int","Int","Int"));
  add("< > <= >=",arrow("Int","Int","Bool"));
  add("=",arrow(a,a,"Bool"));
  add("not",arrow("Bool","Bool"));
  add("count",arrow(vector(a),"Int"));
  add("first",arrow(vector(a),a));
  add("nth",arrow(vector(a),"Int",a));
  add("conj",arrow(vector(a),a,vector(a)));
  add("reverse",arrow(vector(a),vector(a)));
  add("concat",arrow(vector(a),vector(a),vector(a)));
  add("map",arrow(arrow(a,b),vector(a),vector(b)));
  add("filter",arrow(arrow(a,"Bool"),vector(a),vector(a)));
  add("reduce",arrow(arrow(a,b,a),a,vector(b),a));
  add("str",arrow(a,b,"String"));
  add("text-chars",arrow("String",vector("String")));
  add("nullable-or",arrow(["Nullable",a],a,a));
  add("Some",arrow(a,["Optional",a]));
  add("None",["Optional",a]);
  return env;
}
function check(items) {
  let globals=primitives(), result="Unit";
  const aliases=new Map(), families=new Map([["Optional",["Some","None"]]]);
  function annotation(t,vars=new Map()) {
    if (Array.isArray(t)) {
      const [name,...args]=t;
      if (name===R) return row(entries(args).map(([k,v])=>[k,annotation(v,vars)]));
      return [name,...args.map(x=>annotation(x,vars))];
    }
    if (/^[a-z]/.test(t)) {
      if (!vars.has(t)) vars.set(t,fresh());
      return vars.get(t);
    }
    return aliases.get(t)??t;
  }
  function infer(e,env) {
    if (!Array.isArray(e)) {
      const literal=atom(e);
      if (literal) return literal[0];
      return e.includes(".") ? infer(project(e),env) : use(lookup(env,e));
    }
    const [op,...args]=e, [x,y,z]=args;
    const at=u=>infer(u,env);
    switch (op) {
      case "quote": return "Syntax";
      case V: {
        const a=fresh();
        for (const v of args) unify(a,at(v));
        return vector(a);
      }
      case R: {
        const fields=new Map();
        for (const [k,v] of entries(args)) {
          requireRule(k.startsWith(":") && !fields.has(k),"field");
          fields.set(k,at(v));
        }
        return row(fields);
      }
      case "get": case "assoc": {
        requireRule(typeof y==="string" && y.startsWith(":"),"key");
        const r=at(x), a=fresh(), tail=fresh();
        if (op==="assoc" && root(r)[0]==="row") {
          const [fields,end]=fieldsOf(r);
          if (end==="closed") return row(fields.set(y,at(z)));
        }
        unify(r,row([[y,a]],tail));
        return op==="get" ? a : row([[y,at(z)]],tail);
      }
      case "if": {
        unify(at(x),"Bool");
        const t=at(y); unify(t,at(z)); return t;
      }
      case "fn": {
        let scope=env;
        const params=x.slice(1), types=[];
        requireRule(new Set(params).size===params.length,"duplicate parameter");
        for (let i=0;i<params.length;i++) {
          const t=fresh(), rest=params[i]==="&";
          if (rest) requireRule(++i===params.length-1,"rest");
          scope=extend(scope,params[i],mono(rest ? vector(t) : t));
          types.push(rest ? ["rest",t] : t);
        }
        return arrow(...types,infer(y,scope));
      }
      case "let": {
        let scope=env;
        for (const [k,v] of entries(x.slice(1)))
          scope=extend(scope,k,generalize(scope,infer(v,scope)));
        return infer(y,scope);
      }
      case ":": {
        const t=annotation(y);
        if (t[0]==="Nullable") {
          if (x!=="nil") unify(at(x),t[1]);
        } else unify(at(x),t);
        return t;
      }
      case "match": {
        const subject=at(x), out=fresh(), seen=new Set();
        for (const [pat,body] of entries(args.slice(1))) {
          const [key,...names]=Array.isArray(pat)?pat:[pat];
          const ctor=use(lookup(env,key));
          const [, ...types]=key==="None" ? arrow(ctor) : ctor;
          unify(subject,types.pop()); arity(types,names.length);
          requireRule(!seen.has(key),"duplicate arm"); seen.add(key);
          unify(out,infer(body,names.reduce((s,n,i)=>extend(s,n,mono(types[i])),env)));
        }
        const t=root(subject);
        requireRule(lookup(families,Array.isArray(t)?t[0]:t).every(k=>seen.has(k)),"missing arm");
        return out;
      }
      default: {
        const t=fresh();
        unify(at(op),arrow(...args.map(at),t));
        return t;
      }
    }
  }
  const declared=new Set();
  for (const item of items) {
    if (item.kind==="type") {
      const {name,type}=item;
      if (type[0]==="Tagged") {
        const keys=[];
        for (const spec of type.slice(1)) {
          const [k,...args]=Array.isArray(spec)?spec:[spec];
          keys.push(k);
          globals.set(k,mono(arrow(...args.map(t=>annotation(t)),name)));
        }
        families.set(name,keys);
      } else aliases.set(name,annotation(type));
    } else if (item.kind==="expr") result=infer(item.body,globals);
    else {
      let scope=globals;
      const group=item.defs.map(({name,body,signature})=>{
        requireRule(!declared.has(name),"duplicate-definition");
        declared.add(name);
        const scheme=signature ? generalize(globals,annotation(signature)) : mono(fresh());
        if (item.recursive) scope=extend(scope,name,scheme);
        return {name,body,scheme};
      });
      for (const {body,scheme} of group) unify(infer(body,scope),use(scheme,true));
      const outer=globals;
      for (const {name,scheme} of group) globals=extend(globals,name,generalize(outer,scheme.t));
    }
  }
  return {type:root(result),families};
}

// Mutual reachability partitions the adjacent definitions into GROUPs.
function groups(defs) {
  const names=new Set(defs.map(d=>d.name));
  const deps=new Map();
  function scan(e,scope,refs) {
    if (!Array.isArray(e)) {
      if (typeof e==="string" && scope.has(e.split(".")[0])) refs.add(e.split(".")[0]);
      return;
    }
    if (e[0]==="quote") return;
    if (e[0]==="fn") return scan(e[2],scope.difference(new Set(e[1].slice(1))),refs);
    if (e[0]==="let") {
      const local=new Set(scope);
      for (const [k,v] of entries(e[1].slice(1))) { scan(v,local,refs); local.delete(k); }
      return scan(e[2],local,refs);
    }
    for (const x of e) scan(x,scope,refs);
  }
  for (const {name,body} of defs) {
    const refs=new Set([name]);
    scan(body,names,refs);
    deps.set(name,refs);
  }
  const result=[];
  for (const {name} of defs) {
    const refs=deps.get(name);
    for (const k of refs) for (const dep of deps.get(k)) refs.add(dep);
  }
  for (const {name} of defs.toSorted((a,b)=>deps.get(a.name).size-deps.get(b.name).size)) {
    if (!names.has(name)) continue;
    const members=defs.filter(d=>deps.get(name).has(d.name) && deps.get(d.name).has(name));
    result.push({recursive:true,defs:members});
    for (const d of members) names.delete(d.name);
  }
  return result;
}
function plan(program) {
  const items=[],adjacent=[];
  function flush() { items.push(...groups(adjacent.splice(0))); }
  for (let i=0;i<program.length;i++) {
    let form=program[i], signature;
    if (form[0]==="signature" || (Array.isArray(form) && form[0]===":" && program[i+1]?.[0]==="define" && program[i+1][1]===form[1])) {
      signature=form[2];
      const name=form[1];
      form=program[++i];
      requireRule(form?.[0]==="define" && form[1]===name,"signature");
    }
    if (form[0]==="define") {
      const [,name,x,y]=form;
      const body=y===undefined ? x : ["fn",x,y];
      const def={name,body,signature};
      if (body[0]==="fn") adjacent.push(def);
      else { flush(); items.push({defs:[def]}); }
    } else {
      flush();
      items.push(form[0]==="type" ? {kind:"type",name:form[1],type:form[2]} : {kind:"expr",body:form});
    }
  }
  flush();
  return items;
}

function integer(n) {
  requireRule(BigInt.asIntN(64,n)===n,"overflow");
  return n;
}
function equal(a,b) {
  if (a?.params || b?.params) return false;
  if (Array.isArray(a)) return a.length===b.length && a.every((v,i)=>equal(v,b[i]));
  if (a instanceof Map) return a.size===b.size && [...a].every(([k,v])=>b.has(k)&&equal(v,b.get(k)));
  if (a?.tag) return a.tag===b.tag && equal(a.values,b.values);
  if (a?.syntax) return a.syntax===b.syntax;
  return a===b;
}
function primitive(name,[x,y,z]) {
  switch (name) {
    case "+": return integer(x+y);
    case "-": return integer(x-y);
    case "*": return integer(x*y);
    case "quot": requireRule(y!==0n,"division-by-zero"); return integer(x/y);
    case "<": return x<y;
    case ">": return x>y;
    case "<=": return x<=y;
    case ">=": return x>=y;
    case "=": return equal(x,y);
    case "not": return !x;
    case "get": return lookup(x,y);
    case "assoc": return new Map(x).set(y,z);
    case "count": return BigInt(x.length);
    case "first": return primitive("nth",[x,0n]);
    case "nth": requireRule(y>=0n && y<BigInt(x.length),"bounds"); return x[Number(y)];
    case "conj": return [...x,y];
    case "reverse": return x.toReversed();
    case "text-chars": return Array.from(x);
    case "concat": return x.concat(y);
    case "nullable-or": return x??y;
    case "str": return [x,y].map(v=>typeof v==="string"?v:show(v)).join("");
    default: throw Error(`unknown primitive ${name}`);
  }
}

// Each transition consumes one pending instruction. A continuation records
// the lexical environment or the next argument; calls do not use JS recursion.
function evaluate(items,families) {
  const globals=new Map([...primitives().keys(),"get","assoc"].map(k=>[k,Symbol.for(k)]));
  for (const keys of families.values()) for (const tag of keys) globals.set(tag,{tag});
  globals.set("None",{tag:"None",values:[]});
  const stack=[], values=[];
  const visit=(e,env)=>stack.push({kind:"visit",e,env});
  const apply=(fn,args)=>stack.push({kind:"apply",fn,args});
  let result=null;
  for (const item of items) {
    if (item.kind==="type") continue;
    if (item.kind==="expr") visit(item.body,globals);
    else for (const {name,body} of item.defs.toReversed()) {
      stack.push({kind:"define",name});
      visit(body,globals);
    }
    while (stack.length) {
      const step=stack.pop(), {kind,env,e,fn,args}=step;
      switch (kind) {
        case "define": globals.set(step.name,values.pop()); break;
        case "branch": visit(values.pop()?e[2]:e[3],env); break;
        case "let": {
          const scope=step.i===1 ? env : extend(env,e[1][step.i-2],values.pop());
          if (step.i===e[1].length) visit(e[2],scope);
          else {
            stack.push({...step,env:scope,i:step.i+2});
            visit(e[1][step.i+1],scope);
          }
          break;
        }
        case "match": {
          const value=values.pop();
          const [pat,body]=entries(e.slice(2)).find(([p])=>(Array.isArray(p)?p[0]:p)===value.tag);
          const names=Array.isArray(pat)?pat.slice(1):[];
          visit(body,names.reduce((s,n,i)=>extend(s,n,value.values[i]),env));
          break;
        }
        case "collect": {
          const parts=values.splice(values.length-step.n);
          if (e[0]===V) values.push(parts);
          else if (e[0]===R) values.push(new Map(entries(parts)));
          else apply(parts[0],parts.slice(1));
          break;
        }
        case "apply": {
          if (fn.params) {
            let scope=fn.env;
            for (const [i,name] of fn.params.entries()) {
              if (name==="&") { scope=extend(scope,fn.params[i+1],args.slice(i)); break; }
              scope=extend(scope,name,args[i]);
            }
            visit(fn.body,scope);
          } else if (fn.tag) values.push({tag:fn.tag,values:args});
          else if (["map","filter","reduce"].includes(fn.description))
            stack.push({kind:"loop",fn:fn.description,args,i:0,acc:fn.description==="reduce"?args[1]:[]});
          else values.push(primitive(fn.description,args));
          break;
        }
        case "loop": {
          const {i}=step, xs=args.at(-1);
          if (i) {
            const v=values.pop();
            if (fn==="reduce") step.acc=v;
            else if (fn==="map") step.acc.push(v);
            else if (v) step.acc.push(xs[i-1]);
          }
          if (i===xs.length) values.push(step.acc);
          else {
            stack.push({...step,i:i+1});
            apply(args[0],fn==="reduce"?[step.acc,xs[i]]:[xs[i]]);
          }
          break;
        }
        case "visit": {
          if (!Array.isArray(e)) {
            const literal=atom(e);
            if (literal) values.push(literal[1]);
            else if (e.includes(".")) visit(project(e),env);
            else values.push(lookup(env,e));
            break;
          }
          switch (e[0]) {
            case "quote": values.push({syntax:datum(e[1])}); break;
            case ":": visit(e[1],env); break;
            case "fn": values.push({params:e[1].slice(1),body:e[2],env}); break;
            case "if": stack.push({kind:"branch",e,env}); visit(e[1],env); break;
            case "let": stack.push({kind:"let",e,env,i:1}); break;
            case "match": stack.push({kind:"match",e,env}); visit(e[1],env); break;
            default: {
              const parts=e[0]===V || e[0]===R ? e.slice(1) : e;
              stack.push({kind:"collect",e,n:parts.length});
              for (const part of parts.toReversed()) visit(part,env);
            }
          }
        }
      }
    }
    if (item.kind==="expr") result=values.pop();
    arity(values,0);
  }
  return result;
}
function datum(e) {
  if (!Array.isArray(e)) return e;
  if (e[0]===V) return `[${e.slice(1).map(datum).join(" ")}]`;
  if (e[0]===R) return `{${e.slice(1).map(datum).join(" ")}}`;
  return `(${e.map(datum).join(" ")})`;
}
function show(v) {
  if (v===null) return "nil";
  if (typeof v==="symbol") return v.description;
  if (v.tag && !v.values) return v.tag;
  if (v.params) return "#<function>";
  if (typeof v==="string") return JSON.stringify(v);
  if (v.syntax) return v.syntax;
  if (v.tag) return `(${[v.tag,...v.values.map(show)].join(" ")})`;
  if (Array.isArray(v)) return `[${v.map(show).join(" ")}]`;
  if (v instanceof Map) return `{${[...v].map(([k,x])=>`${show(k)} ${show(x)}`).join(" ")}}`;
  return String(v);
}
function typeName(t,names=new Map()) {
  t=root(t);
  if (t instanceof Variable) {
    if (!names.has(t)) names.set(t,String.fromCharCode(97+names.size));
    return names.get(t);
  }
  if (!Array.isArray(t)) return t;
  if (t[0]==="row") {
    const [fields,tail]=fieldsOf(t);
    const parts=[...fields].map(([k,v])=>`${k} ${typeName(v,names)}`);
    if (tail!=="closed") parts.push("& "+typeName(tail,names));
    return `{${parts.join(" ")}}`;
  }
  if (t[0]==="->" && t.at(-2)?.[0]==="rest")
    t=["Variadic",...t.slice(1,-2),t.at(-2)[1],t.at(-1)];
  return `(${t.map(x=>typeName(x,names)).join(" ")})`;
}
export function model(source) {
  const items=plan(read(source));
  const {type,families}=check(items);
  return {type:typeName(type),value:show(evaluate(items,families))};
}
