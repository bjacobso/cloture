type Ty={tag:string,parts:Ty[],variable?:number};

// Match a checked definition's quantified variables against its checked
// use. Rows are unordered and their unused fields instantiate the row tail.
export function instance(pattern:Ty,actual:Ty,reject:(reason:string)=>never){
  const bindings=new Map<number,Ty>();
  function row(t:Ty):Ty[]{
    return t.tag==="Record"?t.parts.flatMap(row):[t];
  }
  function bind(p:Ty,a:Ty){
    if(p.tag==="var"&&p.variable!==undefined){
      const previous=bindings.get(p.variable);
      if(previous) bind(previous,a);
      else bindings.set(p.variable,a);
      return;
    }
    if(p.tag!==a.tag) reject("inconsistent checked instance");
    if(p.tag==="Record"){
      const remaining=row(a), wanted=row(p);
      for(const f of wanted.filter(t=>t.tag==="Field")){
        const index=remaining.findIndex(g=>g.parts[0]?.tag===f.parts[0].tag);
        if(index<0) reject("missing instance field");
        bind(f,remaining.splice(index,1)[0]);
      }
      const tails=wanted.filter(t=>t.tag!=="Field");
      if(tails.length===1) bind(tails[0],{tag:"Record",parts:remaining});
      else if(tails.length||remaining.length) reject("inconsistent record instance");
      return;
    }
    if(p.parts.length!==a.parts.length) reject("inconsistent instance arity");
    p.parts.forEach((part,i)=>bind(part,a.parts[i]));
  }
  bind(pattern,actual);
  function apply(t:Ty):Ty{
    if(t.tag==="var"&&t.variable!==undefined) return bindings.get(t.variable)??t;
    return {...t,parts:t.parts.map(apply)};
  }
  return apply;
}
