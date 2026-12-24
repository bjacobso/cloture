import {readFileSync} from 'node:fs'

const version='forma/2-draft.1'
const head=n=>n?.k==='list'?n.c[0]?.s:undefined
const names=s=>new Set(s.split(' '))
const reserved=names('+ - * quot = < <= > >= get assoc not nth')
const special=names('define fn let if quote quasiquote unquote unquote-splicing signature : type match typeclass instance form macro declarations define-for-syntax service error provide catch effect await with-resource true false nil &')
const num=s=>/^[+-]?\d+$/.test(s)
const join=(...groups)=>[...new Set(groups.flat().filter(Boolean))]
function fail(code,n,phase='check'){
  throw {phase,code,at:n?.at??[1,1],trace:n?.tr??[]}
}
function binding(n){
  if(!n?.s||num(n.s)||/^[:"]|^[FLM]#/.test(n.s)||special.has(n.s)||reserved.has(n.s))fail('invalid-binding',n)
  return n.s
}
function read(src){
  let i=0,l=1,b=1
  const peek=()=>src[i],pos=()=>[l,b]
  function next(){
    const s=String.fromCodePoint(src.codePointAt(i))
    i+=s.length
    if(s==='\n'){l++;b=1}else b+=Buffer.byteLength(s)
    return s
  }
  function space(){
    while(i<src.length){
      if(peek()===';'){while(i<src.length&&peek()!=='\n')next()}
      else if(/[ \t\r\n]/.test(peek()))next()
      else break
    }
  }
  const prefix={"'":'quote','`':'quasiquote','~':'unquote','~@':'unquote-splicing'}
  function datum(){
    space()
    const at=pos(),n={at,orig:at,tr:[],k:'atom'}
    const bad=code=>fail(code,n,'read')
    if(i===src.length)bad('unclosed')
    let s=next(),j='([{'.indexOf(s)
    if(j>=0){
      n.k=['list','vector','record'][j];n.c=[]
      for(;;){
        space()
        if(i===src.length)bad('unclosed')
        if(peek()===')]}'[j]){next();break}
        n.c.push(datum())
      }
      if(j===2){
        const keys=new Set()
        for(let p=0;p<n.c.length;p+=2){
          const key=n.c[p]
          if(!/^:.+/.test(key.s)||!n.c[p+1])fail('invalid-record',key,'read')
          if(keys.has(key.s))fail('duplicate-field',key,'read')
          keys.add(key.s)
        }
      }
      return n
    }
    if(')]}'.includes(s))bad('unexpected-close')
    if(prefix[s]){
      if(s==='~'&&peek()==='@')s+=next()
      return {...n,k:'list',c:[{...n,s:prefix[s]},datum()]}
    }
    if(s==='"'){
      for(;;){
        if(i===src.length)bad('unclosed')
        const x=next();s+=x
        if(x==='"')break
        if(x==='\r'||x==='\n')bad('invalid-string')
        if(x==='\\'){
          if(i===src.length||!'"\\nrt'.includes(peek()))bad('invalid-escape')
          s+=next()
        }
      }
    }else while(i<src.length&&!/[ \t\r\n()[\]{}"'`~;]/.test(peek()))s+=next()
    return {...n,s}
  }
  const a=[]
  for(space();i<src.length;space())a.push(datum())
  return a
}
const brackets={list:'()',record:'{}',vector:'[]'}
function syntax(n){
  if(n.s!==undefined)return n.s
  const [a,b]=brackets[n.k]
  return a+n.c.map(syntax).join(' ')+b
}
const pairs=a=>Array.from({length:a.length/2},(_,i)=>[a[i*2],a[i*2+1]])
const extend=(e,k,v)=>new Map(e).set(k,v)
const tag=(name,...args)=>({name,args})
const callable=(fn,name)=>({fn,primitive:name})
const action=run=>({run})
const display=v=>{
  if(v===null)return 'nil'
  if(typeof v==='string')return JSON.stringify(v)
  if(typeof v!=='object')return String(v)
  if(v.k)return syntax(v)
  if(v.fn)return '#<function>'
  if(v.run)return '#<effect>'
  if(v instanceof Map)return '{'+[...v].map(([k,x])=>k+' '+display(x)).join(' ')+'}'
  if(Array.isArray(v))return '['+v.map(display).join(' ')+']'
  if(v.name)return '('+[v.name,...v.args.map(display)].join(' ')+')'
  return v.token
}
function equal(a,b){
  if(!a||typeof a!=='object'||!b)return a===b
  if(a.fn)return !!a.primitive&&a.primitive===b.primitive
  if(a instanceof Map)return a.size===b.size&&[...a].every(([k,x])=>b.has(k)&&equal(x,b.get(k)))
  if(Array.isArray(a))return a.length===b.length&&a.every((x,i)=>equal(x,b[i]))
  if(a.name)return a.name===b.name&&equal(a.args,b.args)
  return !a.run&&display(a)===display(b)
}
const integer=(v,n)=>BigInt.asIntN(64,v)===v?v:fail('overflow',n,'run')
const V=(rigid=false)=>({v:true,rigid})
const T=(h,...a)=>({h,a})
const arrow=(...a)=>T('->',...a)
const vec=t=>T('Vector',t)
const record=(fields,tail)=>({...T('{}'),fields:new Map(fields),tail})
const eff=(t,errors=[],req=[])=>({...T('Effect',t),errors:join(errors),req:join(req)})
const scalar=names('Int Bool String Unit Syntax Symbol Keyword')
function root(t){
  if(t?.link)return root(t.link)
  if(t?.h?.v&&t.h.link){
    const h=root(t.h)
    return {...t,h:h.v?h:h.h}
  }
  return t
}
function row(t){
  const fields=new Map(t.fields)
  let tail=root(t.tail)
  while(tail?.fields){
    for(const [k,x] of tail.fields)if(!fields.has(k))fields.set(k,x)
    tail=root(tail.tail)
  }
  return {fields,tail}
}
function vars(t,s=new Set()){
  t=root(t)
  if(!t)return s
  if(t.v)s.add(t)
  else{
    if(t.h?.v)vars(t.h,s)
    for(const x of t.a)vars(x,s)
    if(t.fields){for(const x of t.fields.values())vars(x,s);vars(t.tail,s)}
  }
  return s
}
function copy(t,m=new Map()){
  t=root(t)
  if(!t)return t
  if(t.v)return m.get(t)??t
  if(t.fields)return record([...t.fields].map(([k,x])=>[k,copy(x,m)]),copy(t.tail,m))
  return {...t,h:t.h?.v?copy(t.h,m):t.h,a:t.a.map(x=>copy(x,m))}
}
function printType(t,m=new Map()){
  t=root(t)
  const show=x=>printType(x,m)
  if(t.v){if(!m.has(t))m.set(t,String.fromCharCode(97+m.size%26)+(m.size>=26?Math.floor(m.size/26):''));return m.get(t)}
  if(t.fields){
    const {fields,tail}=row(t)
    return '{'+[...[...fields].map(([k,x])=>k+' '+show(x)),...(tail?['| '+show(tail)]:[])].join(' ')+'}'
  }
  if(t.errors)return `(Effect ${show(t.a[0])} [${[...t.errors].sort().join(' ')}] [${[...t.req].sort().join(' ')}])`
  return t.a.length?'('+[t.h,...t.a.map(show)].join(' ')+')':t.h
}
const scheme=(t,q=[],cs=[])=>({t,q,cs})
const poly=t=>scheme(t,[...vars(t)])
const expr=(t,f)=>({t,f})
const constant=(t,v)=>expr(t,()=>v)
const mono=(e,k,t)=>extend(e,k,scheme(t))
const fresh=(q,rigid=false)=>new Map([...q].map(x=>[x,V(rigid)]))
function free(e){
  const set=new Set()
  for(const {t,q} of e.values())for(const x of vars(t))if(!q.includes(x))set.add(x)
  return set
}
function program(source,trace){
  const forms=read(source),types=new Map(),ctors=new Map(),classes=new Map(),ops=new Map()
  const env=new Map(),values=new Map(),helpers=new Map(),hvals=new Map(),macros=new Map(),globals=new Set()
  const trail=[]
  let refine=false,checkingHelper=false,site,depth=0,work=0,context,obligations=[]
  function undo(i){while(trail.length>i)delete trail.pop().link}
  function unify(a,b,n){
    a=root(a);b=root(b)
    if(a===b)return
    if(a.v||b.v){
      if(!a.v||a.rigid&&b.v&&!b.rigid)[a,b]=[b,a]
      if(a.rigid&&!refine)fail('mismatch',n)
      if(vars(b).has(a))fail('infinite-type',n)
      trail.push(a);a.link=b;return
    }
    if(a.h?.v||b.h?.v){
      const family=t=>{
        if(t.h?.v)return t.h
        if(t.h!=='Vector'&&types.get(t.h)?.params.length!==1)fail('mismatch',n)
        return T(t.h)
      }
      unify(family(a),family(b),n)
    }else if(a.h!==b.h)fail('mismatch',n)
    if(a.a.length!==b.a.length||!!a.rest!==!!b.rest)fail('mismatch',n)
    if(a.fields){
      const x=row(a),y=row(b),left=[],right=[]
      for(const [k,t] of x.fields){
        if(y.fields.has(k))unify(t,y.fields.get(k),n)
        else left.push([k,t])
      }
      for(const p of y.fields)if(!x.fields.has(p[0]))right.push(p)
      if(left.length&&!y.tail||right.length&&!x.tail)fail(x.tail||y.tail?'missing-field':'mismatch',n)
      if(x.tail&&y.tail){
        if(!left.length&&!right.length)unify(x.tail,y.tail,n)
        else{
          if(x.tail===y.tail)fail('infinite-type',n)
          const r=V()
          unify(x.tail,record(right,r),n);unify(y.tail,record(left,r),n)
        }
      }else if(x.tail)unify(x.tail,record(right),n)
      else if(y.tail)unify(y.tail,record(left),n)
    }
    if(a.errors)for(const k of ['errors','req'])if([...a[k]].sort().join()!==[...b[k]].sort().join())fail('mismatch',n)
    a.a.forEach((x,i)=>unify(x,b.a[i],n))
  }
  function parse(n,m=new Map(),pattern=false){
    const bad=()=>fail(pattern?'invalid-instance-pattern':'mismatch',pattern||n)
    if(!n)bad()
    if(n.k==='record'&&!pattern)return record(pairs(n.c).map(([k,x])=>[k.s,parse(x,m)]))
    let h=n.s??head(n),args=n.c?.slice(1)??[]
    if(!h)bad()
    if(!pattern&&h==='Effect')return eff(parse(args[0],m),...args.slice(1).map(x=>x.c.map(y=>y.s)))
    const a=args.map(x=>parse(x,m,pattern))
    if(/^[a-z]/.test(h)){
      if(a.length){
        if(m.get(h)?.family&&a.length===1)return T(m.get(h).family,...a)
        bad()
      }
      if(!m.has(h))m.set(h,V())
      return m.get(h)
    }
    if(scalar.has(h)&&!a.length||h==='Vector'&&a.length===1)return T(h,...a)
    if(!pattern&&h==='Nullable'&&a.length===1&&!['Int','String','Bool'].includes(a[0].h))bad()
    if(!pattern&&(h==='->'&&a.length||['Optional','Nullable'].includes(h)&&a.length===1))return T(h,...a)
    const d=types.get(h)
    if(!d||d.params.length!==a.length)bad()
    if(d.alias){
      if(pattern)bad()
      return copy(d.alias,new Map(d.params.map((x,i)=>[x,a[i]])))
    }
    return T(h,...a)
  }
  function invoke(fn,args,n){
    if(checkingHelper&&(++depth>150||++work>100000))fail('computation-depth',site??n)
    try{
      const v=fn.fn(args,n)
      if(checkingHelper&&Array.isArray(v)&&(work+=v.length)>100000)fail('computation-depth',site??n)
      return v
    }finally{if(checkingHelper)depth--}
  }
  function prim(name,t,f,runtime=true){
    const s=poly(t),v=callable(f,name)
    if(runtime){env.set(name,s);values.set(name,v)}
    helpers.set(name,s);hvals.set(name,v)
  }
  const I=T('Int'),B=T('Bool'),S=T('String'),U=T('Unit'),Y=T('Syntax')
  for(const [name,f] of Object.entries({'+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,quot:(a,b,n)=>b===0n?fail('division-by-zero',n,'run'):a/b}))
    prim(name,arrow(I,I,I),([a,b],n)=>integer(f(a,b,n),n))
  for(const [name,f] of Object.entries({'<':(a,b)=>a<b,'<=':(a,b)=>a<=b,'>':(a,b)=>a>b,'>=':(a,b)=>a>=b}))
    prim(name,arrow(I,I,B),args=>f(...args))
  const a=V(),b=V()
  prim('=',arrow(a,a,B),args=>equal(...args))
  prim('not',arrow(B,B),([x])=>!x)
  prim('count',arrow(vec(a),I),([x])=>BigInt(x.length))
  prim('nth',arrow(vec(a),I,a),([x,i],n)=>i<0n||i>=x.length?fail('bounds',n,'run'):x[i])
  prim('conj',arrow(vec(a),a,vec(a)),([x,y])=>[...x,y])
  // Direct calls use the literal key to infer a more precise row below.
  prim('get',{...arrow(a,T('Keyword'),b),projection:'get'},([x,k])=>x.get(k.token))
  prim('assoc',{...arrow(a,T('Keyword'),b,V()),projection:'assoc'},([x,k,v])=>extend(x,k.token,v))
  prim('map',arrow(arrow(a,b),vec(a),vec(b)),([f,x],n)=>x.map(y=>invoke(f,[y],n)))
  prim('filter',arrow(arrow(a,B),vec(a),vec(a)),([f,x],n)=>x.filter(y=>invoke(f,[y],n)))
  prim('reduce',arrow(arrow(b,a,b),b,vec(a),b),([f,z,x],n)=>x.reduce((r,y)=>invoke(f,[r,y],n),z))
  prim('syntax-kind',arrow(Y,S),([x])=>x.k,false)
  prim('syntax-children',arrow(Y,vec(Y)),([x])=>x.c??[],false)
  prim('syntax-token',arrow(Y,S),([x])=>x.s??fail('syntax-atom',x),false)
  prim('syntax-error',arrow(Y,S,a),([x])=>fail('syntax-error',x),false)
  env.set('None',poly(T('Optional',a)));values.set('None',tag('None'))
  env.set('Some',poly(arrow(a,T('Optional',a))));values.set('Some',callable(([x])=>tag('Some',x),'Some'))
  env.set('nullable-or',poly(arrow(T('Nullable',a),a,a)));values.set('nullable-or',callable(([x,d])=>x??d,'nullable-or'))
  env.set('succeed',poly(arrow(a,eff(a))));values.set('succeed',callable(([x])=>action(()=>x),'succeed'))

  // Class predicates travel with a scheme. At instantiation, the expression
  // receives a fresh predicate whose evidence is filled in after unification.
  function instantiate(s,n){
    const m=fresh(s.q)
    const cs=s.cs.map(c=>({...c,ts:c.ts.map(t=>copy(t,m)),n,evidence:null}))
    obligations.push(...cs)
    return {t:copy(s.t,m),cs}
  }
  function resolve(c,assume=[],method){
    const {cls,ts,n}=c
    const matches=assume.find(d=>d.cls===cls&&d.ts.every((x,i)=>root(x)===root(ts[i])))
    if(matches)return r=>r.get(matches)
    const heads=ts.map(root)
    const possible=cls.instances.filter(d=>d.pats.every((p,i)=>p.v||heads[i].v||heads[i].h?.v||p.h===heads[i].h))
    function unknown(){
      if(method&&heads.some(t=>[...vars(t)].some(x=>x.rigid)))fail('missing-constraint',method)
      return null
    }
    if(heads.some(x=>x.h?.v))return unknown()
    if(!possible.length){
      if(heads.some(x=>x.v))return unknown()
      fail('missing-instance',n)
    }
    if(possible.length>1)return unknown()
    const d=possible[0],m=new Map()
    function match(p,t){
      t=root(t)
      if(p.v){
        if(m.has(p))unify(m.get(p),t,n)
        else m.set(p,t)
        return true
      }
      if(t.v)return false
      if(t.h!==p.h)fail('missing-instance',n)
      return p.a.every((x,i)=>match(x,t.a[i]))
    }
    if(!d.pats.every((p,i)=>match(p,ts[i])))return unknown()
    const deps=d.pred.map(p=>resolve({...p,n,ts:p.ts.map(x=>m.get(x))},assume,method))
    if(deps.some(x=>!x))return null
    return r=>({d,ds:deps.map(f=>f(r))})
  }
  function general(t,e,start,n,assume=[],method){
    const outer=free(e),visible=vars(t),cs=[]
    for(const c of obligations.splice(start)){
      c.evidence=resolve(c,assume,method)
      if(c.evidence)continue
      const vs=[...new Set(c.ts.flatMap(x=>[...vars(x)]))]
      if(vs.some(x=>!visible.has(x)&&!outer.has(x)))fail('ambiguous-instance',n)
      if(vs.length&&vs.every(x=>outer.has(x)))obligations.push(c)
      else{
        if(method)fail('missing-constraint',method)
        cs.push(c);c.evidence=r=>r.get(c)
      }
    }
    return scheme(t,[...vars(t)].filter(x=>!x.rigid&&!outer.has(x)),cs)
  }
  function bound(s,x,r,self){
    if(!s.cs.length)return x.f(r)
    return {specialize:ds=>{
      const rr=new Map(r)
      s.cs.forEach((c,i)=>rr.set(c,ds[i]))
      const v=x.f(rr)
      if(self)rr.set(self,v)
      return v
    }}
  }
  function variable(n,e){
    const k=n.s,s=e.get(k)
    if(!s){
      const i=k.lastIndexOf('.')
      if(i>0)return field(variable({...n,s:k.slice(0,i)},e),':'+k.slice(i+1),n)
      fail('unbound',n)
    }
    const {t,cs}=instantiate(s,n)
    return expr(t,r=>{
      const v=r.get(k)
      if(!cs.length)return v
      const ds=cs.map(c=>c.evidence(r))
      if(s.method){
        const {d,ds:args}=ds[0],scope=new Map(d.r)
        d.pred.forEach((p,i)=>scope.set(p,args[i]))
        return d.methods.get(k).f(scope)
      }
      return v.specialize(ds)
    })
  }
  function field(x,key,n,y){
    const t=root(x.t)
    if(t.v)unify(t,record([],V()),n)
    if(!root(t).fields)fail('mismatch',n)
    let {fields,tail}=row(root(t))
    if(!fields.has(key)&&tail){
      const v=V(),next=V()
      unify(tail,record([[key,v]],next),n)
      fields.set(key,v);tail=next
    }
    if(!y){
      if(!fields.has(key))fail('missing-field',n)
      return expr(fields.get(key),r=>x.f(r).get(key))
    }
    fields.set(key,y.t)
    return expr(record(fields,tail),r=>extend(x.f(r),key,y.f(r)))
  }
  function parameters(ns){
    const ps=[],seen=new Set()
    let rest=false
    for(let i=0;i<ns.length;i++){
      if(ns[i].s==='&'){
        if(i!==ns.length-2)fail('invalid-binding',ns[i])
        rest=true;i++
      }
      const k=binding(ns[i])
      if(seen.has(k))fail('invalid-binding',ns[i])
      seen.add(k);ps.push(k)
    }
    return {ps,rest}
  }
  function lambda(params,body,e,want,loc){
    const {ps,rest}=parameters(params.c),ts=ps.map(()=>V()),result=V()
    const t={...arrow(...ts,result),rest}
    if(want)unify(t,want,loc)
    const scope=new Map(e)
    ps.forEach((p,i)=>scope.set(p,scheme(rest&&i===ps.length-1?vec(ts[i]):ts[i])))
    const prev=context;context=null
    const x=check(body,scope,result,want?loc:body)
    context=prev
    return expr(t,r=>callable(args=>{
      const rr=new Map(r)
      ps.forEach((p,i)=>rr.set(p,rest&&i===ps.length-1?args.slice(i):args[i]))
      return x.f(rr)
    }))
  }
  function check(n,e,want,loc=n){
    const w=root(want)
    if(w?.h==='Nullable'){
      const x=infer(n,e)
      if(!['Nullable','Unit'].includes(root(x.t).h))unify(x.t,w.a[0],loc)
      else if(root(x.t).h==='Nullable')unify(w,x.t,loc)
      return expr(w,x.f)
    }
    const x=infer(n,e,w,loc)
    if(want)unify(x.t,want,loc)
    return x
  }
  function infer(n,e,w,loc){
    if(n.s!==undefined){
      const s=n.s
      if(num(s))return expr(I,()=>integer(BigInt(s),n))
      if(s.startsWith('"'))return constant(S,JSON.parse(s.replace(/[\x00-\x1f]/g,c=>`\\u${c.charCodeAt(0).toString(16).padStart(4,'0')}`)))
      if(s.startsWith(':'))return constant(T('Keyword'),{token:s})
      if(s==='true'||s==='false')return constant(B,s==='true')
      if(s==='nil')return constant(U,null)
      return variable(n,e)
    }
    if(n.k==='vector'){
      const t=w?.h==='Vector'?w.a[0]:V()
      const xs=n.c.map(a=>check(a,e,t))
      return expr(vec(t),r=>xs.map(x=>x.f(r)))
    }
    if(n.k==='record'){
      const target=w?.fields?row(w):null,xs=new Map()
      for(const [k,v] of pairs(n.c)){
        const expected=root(target?.fields.get(k.s))
        if(expected?.h==='Optional'){
          const x=check(v,e,v.k==='record'?expected.a[0]:undefined)
          if(root(x.t).h==='Optional'){unify(x.t,expected,v);xs.set(k.s,x)}
          else{unify(x.t,expected.a[0],v);xs.set(k.s,expr(expected,r=>tag('Some',x.f(r))))}
        }else xs.set(k.s,check(v,e,expected))
      }
      if(target)for(const [k,t] of target.fields)if(!xs.has(k)){
        if(root(t).h==='Optional')xs.set(k,constant(t,tag('None')))
        else fail('missing-field',n)
      }
      return expr(record([...xs].map(([k,x])=>[k,x.t])),r=>new Map([...xs].map(([k,x])=>[k,x.f(r)])))
    }
    const [op,...args]=n.c,[x,y,z]=args,h=op?.s
    if(!op)fail('mismatch',n)
    if(checkingHelper&&(effectOps.has(h)||ops.has(h)))fail('forbidden-computation',n)
    if(arities.has(h)&&arities.get(h)!==args.length)fail('mismatch',op)
    if(h==='quote'||h==='quasiquote'||h==='unquote'||h==='unquote-splicing'){
      if(args.length!==1)fail('quote-arity',n)
      if(h==='quote')return constant(Y,x)
      if(h!=='quasiquote')fail('unquote-outside',n)
      if(!checkingHelper)fail('unquote-outside',n)
      const build=quotation(x,1,false,(a,splice)=>check(a,e,splice?vec(Y):Y).f)
      return expr(Y,r=>hygiene(build(r,site)))
    }
    if(h===':'){
      const t=parse(y)
      return check(x,e,t)
    }
    if(h==='fn')return lambda(x,y,e,w,loc)
    if(h==='let'){
      if(x.k!=='vector'||x.c.length%2)fail('mismatch',x)
      const binds=[]
      let scope=e
      for(const [key,value] of pairs(x.c)){
        const k=binding(key),i=obligations.length,v=check(value,scope),s=general(v.t,scope,i,value)
        binds.push({k,v,s});scope=extend(scope,k,s)
      }
      const out=check(y,scope,w)
      return expr(out.t,r=>{
        for(const {k,v,s} of binds)r=extend(r,k,bound(s,v,r))
        return out.f(r)
      })
    }
    if(h==='if'){
      const cond=check(x,e,B),yes=check(y,e,w),no=check(z,e,w??yes.t)
      return expr(yes.t,r=>cond.f(r)?yes.f(r):no.f(r))
    }
    if(h==='get'||h==='assoc'){
      const r=check(x,e)
      if(!y.s?.startsWith(':'))fail('mismatch',y)
      return field(r,y.s,x,h==='assoc'?check(z,e):null)
    }
    if(h==='match'){
      if(args.length%2!==1)fail('mismatch',n)
      return matchExpr(n,e,w)
    }
    if(effectOps.has(h)&&h!=='succeed')return effectExpr(n,e,w)
    if(n.domain)return domainCall(n,e)
    const start=obligations.length,fn=check(op,e),end=obligations.length
    if(root(fn.t).v)unify(fn.t,arrow(...args.map(()=>V()),V()),op)
    const t=root(fn.t),len=t.a.length-1
    if(t.h!=='->'||(t.rest?args.length<len-1:args.length!==len))fail('mismatch',op)
    if(t.projection){
      const r=check(x,e)
      if(!y.s?.startsWith(':'))fail('mismatch',y)
      const out=field(r,y.s,x,t.projection==='assoc'?check(z,e):null)
      return expr(out.t,r=>{fn.f(r);return out.f(r)})
    }
    const xs=args.map((v,i)=>check(v,e,t.a[Math.min(i,len-1)]))
    for(const c of obligations.slice(start,end)){
      const index=c.positions?Math.max(...c.positions):args.length-1
      c.n=args[index]??op
    }
    return expr(t.a[len],r=>invoke(fn.f(r),xs.map(x=>x.f(r)),n))
  }
  const handlers=Symbol(),effectOps=names('fail succeed catch effect await provide run-effect with-resource')
  const arities=new Map(Object.entries({fn:2,let:2,if:3,':':2,assoc:3,get:2,fail:1,catch:3,effect:1,await:1,provide:2,'run-effect':1,'with-resource':2}))
  function asEffect(x,n){
    const t=root(x.t)
    if(t.v)unify(t,eff(V()),n)
    if(!root(t).errors)fail('mismatch',n)
    return root(t)
  }
  function effectExpr(n,e,w){
    const [op,x,y,z]=n.c,h=op.s
    if(h==='effect'){
      const prev=context,ctx=context={errors:[],req:[]}
      const out=check(x,e,w?.errors?w.a[0]:undefined)
      context=prev
      return expr(eff(out.t,ctx.errors,ctx.req),r=>action(p=>out.f(extend(r,handlers,p))))
    }
    if(h==='fail'){
      const v=check(x,e),k=root(v.t).h
      if(!types.get(k)?.error)fail('mismatch',x)
      return expr(eff(V(),[k]),r=>{
        const failure=v.f(r)
        return action(()=>{throw {failure}})
      })
    }
    if(h==='with-resource'){
      const [name,acq,rel]=x.c,k=binding(name),a=check(acq,e),at=asEffect(a,acq)
      const scope=mono(e,k,at.a[0]),release=check(rel,scope),rt=asEffect(release,rel)
      unify(rt.a[0],U,rel)
      const body=check(y,scope),bt=asEffect(body,y)
      return expr(eff(bt.a[0],join(at.errors,bt.errors,rt.errors),join(at.req,bt.req,rt.req)),r=>{
        const acquire=a.f(r)
        return action(p=>{
          const rr=extend(r,k,acquire.run(p))
          let result,err
          try{result=body.f(rr).run(p)}catch(ex){if(!ex.failure)throw ex;err=ex}
          try{release.f(rr).run(p)}catch(ex){if(!err||!ex.failure)throw ex}
          if(err)throw err
          return result
        })
      })
    }
    if(h==='provide'){
      const provider=check(x,e),pt=root(provider.t)
      if(!pt.fields)fail('mismatch',x)
      const {fields}=row(pt)
      for(const [key,t] of fields){
        const sig=ops.get(key.slice(1))
        if(!sig)fail('mismatch',x)
        unify(t,arrow(...sig.a.slice(0,-1),sig.a.at(-1).a[0]),x)
      }
      const v=check(y,e),t=asEffect(v,y)
      return expr(eff(t.a[0],t.errors,t.req.filter(k=>!fields.has(':'+k))),r=>{
        const local=provider.f(r),a=v.f(r)
        return action(p=>a.run(new Map([...p,...local])))
      })
    }
    const v=check(x,e),t=asEffect(v,x)
    if(h==='run-effect'){
      if(t.errors.length||t.req.length)fail('unresolved-effects',n)
      return expr(t.a[0],r=>v.f(r).run(new Map()))
    }
    if(h==='await'){
      if(!context)fail('unresolved-effects',n)
      context.errors.push(...t.errors);context.req.push(...t.req)
      return expr(t.a[0],r=>v.f(r).run(r.get(handlers)))
    }
    const [label,name]=y.c,k=binding(name)
    if(!types.get(label.s)?.error)fail('mismatch',label)
    const recover=check(z,mono(e,k,T(label.s))),u=asEffect(recover,z)
    unify(t.a[0],u.a[0],z)
    return expr(eff(t.a[0],join(t.errors.filter(x=>x!==label.s),u.errors),join(t.req,u.req)),r=>{
      const a=v.f(r)
      return action(p=>{
        try{return a.run(p)}catch(ex){
          if(ex.failure?.name!==label.s)throw ex
          return recover.f(extend(r,k,ex.failure)).run(p)
        }
      })
    })
  }
  function constructor(d,k,payload,out,indexed,n){
    const t=arrow(...payload,out),s=poly(t)
    ctors.set(k,{s,d,indexed})
    d.keys.push(k);d.indexed||=indexed
    env.set(k,s);values.set(k,callable(args=>tag(k,...args),k))
  }
  const optional={keys:[],params:[a]}
  types.set('Optional',optional)
  ctors.set('None',{s:poly(arrow(T('Optional',a))),d:optional})
  ctors.set('Some',{s:env.get('Some'),d:optional})
  optional.keys.push('None','Some')
  function declareType(n){
    const [op,key,body]=n.c,h=key.s??head(key),m=new Map()
    for(const x of key.c?.slice(1)??[])m.set(x.s,V())
    const d={params:[...m.values()],keys:[],error:op.s==='error'}
    types.set(h,d)
    if(d.error)return constructor(d,h,[parse(body)],T(h),false,n)
    if(head(body)!=='Tagged'){d.alias=parse(body,m);return}
    for(const c of body.c.slice(1)){
      const k=c.s??head(c),ps=c.c?.slice(1)??[],scope=new Map(m)
      const i=ps.findIndex(x=>x.s===':returns')
      const payload=(i<0?ps:ps.slice(0,i)).map(x=>parse(x,scope))
      const out=i<0?T(h,...d.params):parse(ps[i+1],scope)
      if(out.h!==h)fail('mismatch',c)
      constructor(d,k,payload,out,i>=0,c)
    }
  }
  function matchExpr(n,e,w){
    const [op,subject,...arms]=n.c,x=check(subject,e)
    if(root(x.t).v){
      const first=arms.find((p,i)=>i%2===0&&p.s!=='_')
      const c=ctors.get(first?.s??head(first))
      if(!c)fail('mismatch',subject)
      const out=c.s.t.a.at(-1)
      unify(x.t,T(out.h,...out.a.map(()=>V())),subject)
    }
    const t=root(x.t),d=types.get(t.h)
    if(!d?.keys.length)fail('mismatch',subject)
    const remaining=new Set(),seen=new Set(),cases=new Map()
    for(const k of d.keys){
      const {s}=ctors.get(k),mark=trail.length
      refine=true
      try{unify(t,copy(s.t,fresh(s.q)).a.at(-1),op);remaining.add(k)}
      catch(ex){if(!ex.code)throw ex}
      finally{refine=false;undo(mark)}
    }
    const result=w??V()
    for(const [pat,body] of pairs(arms)){
      const k=pat.s??head(pat),params=pat.c?.slice(1)??[]
      if(seen.has(k))fail('duplicate-case',pat)
      if(seen.has('_')||k==='_'&&!remaining.size)fail('unreachable-case',pat)
      seen.add(k)
      const mark=trail.length,scope=new Map(e),witness=[],outside=free(e)
      if(k==='_')remaining.clear()
      else{
        const c=ctors.get(k)
        if(c?.d!==d)fail('mismatch',pat)
        if(!remaining.delete(k))fail('impossible-case',pat)
        const m=fresh(c.s.q),ts=copy(c.s.t,m).a,out=ts.pop()
        if(params.length!==ts.length)fail('mismatch',pat)
        for(const v of m.values())if(!vars(out).has(v)){v.rigid=true;witness.push(v)}
        refine=!!d.indexed
        try{unify(out,t,pat)}finally{refine=false}
        params.forEach((p,i)=>{if(p.s!=='_')scope.set(binding(p),scheme(ts[i]))})
      }
      const expected=root(result),inferArm=d.indexed&&expected.v&&!expected.rigid
      const arm=check(body,scope,inferArm?undefined:result)
      if(witness.some(v=>vars(arm.t).has(v)||[...outside].some(x=>vars(x).has(v))))fail('existential-escape',body)
      if(d.indexed){
        const resolved=copy(arm.t)
        const saved=trail.slice(mark).filter(v=>!v.rigid&&!outside.has(v)).map(v=>[v,copy(v)])
        undo(mark)
        for(const [v,to] of saved)if(!v.link&&v!==to&&!vars(to).has(v))unify(v,to,body)
        if(inferArm)unify(result,resolved,body)
      }
      cases.set(k,{params,arm})
    }
    if(remaining.size)fail('missing-case',op)
    return expr(result,r=>{
      const v=x.f(r),{params,arm}=cases.get(v.name)??cases.get('_'),rr=new Map(r)
      params.forEach((p,i)=>rr.set(p.s,v.args[i]))
      return arm.f(rr)
    })
  }
  function declareClass(n){
    const [,header,...methods]=n.c,[name,...args]=header.c
    const higher=!!args[0].c,params=args.map(x=>x.s??head(x))
    const cls={name:name.s,higher,params,methods:new Map(),instances:[]}
    classes.set(name.s,cls)
    for(const method of methods){
      const [,key,sig]=method.c,inputs=sig.c.slice(1,-1)
      const positions=params.map(p=>inputs.findIndex(x=>higher?head(x)===p:x.s===p))
      if(positions.includes(-1))fail('ambiguous-instance',method)
      const m=new Map()
      if(higher)m.set(params[0],{family:V()})
      const t=parse(sig,m),ts=positions.map(i=>t.a[i])
      const s={...poly(t),method:true,cs:[{cls,ts,positions}]}
      cls.methods.set(key.s,sig)
      env.set(key.s,s)
    }
  }
  function declareInstance(n){
    const [,header,...items]=n.c,[name,...args]=header.c,cls=classes.get(name.s)
    if(!cls||args.length!==cls.params.length)fail('invalid-instance-pattern',n)
    const m=new Map()
    let pats
    if(cls.higher){
      const k=args[0].s
      if(k!=='Vector'&&types.get(k)?.params.length!==1)fail('invalid-instance-pattern',n)
      pats=[T(k,V())]
    }else pats=args.map(x=>parse(x,m,n))
    if(pats.every(x=>x.v)||cls.instances.some(d=>d.pats.every((p,i)=>p.v||pats[i].v||p.h===pats[i].h)))fail('ambiguous-instance',n)
    const counts=new Map()
    function count(t){
      if(t.v)counts.set(t,(counts.get(t)??0)+1)
      else t.a.forEach(count)
    }
    pats.forEach(count)
    const pred=[]
    if(items[0]?.s===':where'){
      items.shift()
      const list=items[0]?.k==='vector'?items.shift().c:[]
      for(const p of list){
        const c=classes.get(head(p)),vs=p.c.slice(1),left=new Map(counts)
        if(!c||c.higher||vs.length!==c.params.length)fail('invalid-prerequisite',p)
        const ts=vs.map(x=>{
          if(!x.s||!/^[a-z]/.test(x.s))fail('invalid-prerequisite',x)
          const t=m.get(x.s)
          if(!t)fail('ambiguous-instance',x)
          if(!left.get(t))fail('invalid-prerequisite',x)
          left.set(t,left.get(t)-1)
          return t
        })
        pred.push({cls:c,ts})
      }
    }
    const d={pats,pred,methods:new Map()}
    for(const t of m.values())t.rigid=true
    for(const def of items){
      const [,key,params,body]=def.c,sig=cls.methods.get(key.s)
      if(!sig)fail('mismatch',def)
      const sub=new Map(cls.params.map((k,i)=>[k,cls.higher?{family:pats[i].h}:pats[i]]))
      const t=parse(sig,sub)
      for(const v of vars(t))v.rigid=true
      const start=obligations.length
      const method=body?lambda(params,body,env,t,def):check(params,env,t,def)
      general(t,env,start,def,pred,def)
      d.methods.set(key.s,method)
    }
    if(d.methods.size!==cls.methods.size)fail('mismatch',n)
    cls.instances.push(d)
    return r=>{d.r=new Map(r)}
  }

  // Keep authored coordinates separate from the primary diagnostic site.
  let serial=0,expansions=0,nodes=0
  const frame=(m,n)=>({name:m.name,definition:m.node.orig,invocation:n.orig,arguments:n.c.slice(1).map(x=>x.orig)})
  function charge(n){
    if(++nodes>300000)fail('computation-depth',site??n)
  }
  function traced(n,tr){
    charge(n)
    return {...n,tr:join(tr,n.tr),...(n.c?{c:n.c.map(x=>traced(x,tr))}:{})}
  }
  function generated(n,call){
    charge(call)
    return {...n,at:call.at,tr:call.tr,introduced:true}
  }
  function quotation(n,depth,container,escape){
    const h=head(n),isEscape=h==='unquote'||h==='unquote-splicing'
    if(isEscape||h==='quasiquote'){
      if(n.c.length!==2)fail('quote-arity',n)
      if(isEscape&&depth===1){
        const splice=h==='unquote-splicing'
        if(splice&&!container)fail('splice-context',n)
        const f=escape(n.c[1],splice,n)
        return Object.assign((r,call)=>f(r,call),{splice})
      }
      depth+=isEscape?-1:1
    }
    if(!n.c)return (_,call)=>generated(n,call)
    const parts=n.c.map(x=>quotation(x,depth,true,escape))
    return (r,call)=>{
      const c=[]
      for(const p of parts){
        const v=p(r,call)
        if(p.splice)c.push(...v);else c.push(v)
      }
      return {...generated(n,call),c}
    }
  }
  function hygiene(n,ren=new Map()){
    if(!n.introduced)return n
    if(n.s){
      const [base,...suffix]=n.s.split('.')
      return {...n,introduced:false,s:ren.has(base)?[ren.get(base),...suffix].join('.'):n.s}
    }
    const h=head(n),c=[...n.c]
    if(['quote','quasiquote','macro'].includes(h))return n
    function rename(x){
      if(!x.introduced||x.s==='&'||x.s==='_')return x
      const s=`$local${++serial}$${x.s}`
      ren=extend(ren,x.s,s)
      return {...x,s,introduced:false}
    }
    if(h==='match'||h==='catch'){
      c[1]=hygiene(c[1],ren)
      const outer=ren
      for(let i=2;i<c.length;i+=2){
        ren=outer
        if(c[i].c&&c[i].introduced)c[i]={...c[i],c:[c[i].c[0],...c[i].c.slice(1).map(rename)]}
        c[i+1]=hygiene(c[i+1],ren)
      }
      return {...n,c,introduced:false}
    }
    if(h==='with-resource'&&c[1]?.k==='vector'){
      const [key,acquire,release]=c[1].c,x=hygiene(acquire,ren)
      c[1]={...c[1],c:[rename(key),x,hygiene(release,ren)]}
      c[2]=hygiene(c[2],ren)
      return {...n,c,introduced:false}
    }
    if((h==='let'||h==='fn'||h==='define'&&c.length===4)&&c[h==='define'?2:1]?.k==='vector'){
      const idx=h==='define'?2:1,params=c[idx],ps=[]
      if(h==='let')for(const [k,v] of pairs(params.c)){
        const rhs=hygiene(v,ren)
        ps.push(rename(k),rhs)
      }
      else ps.push(...params.c.map(rename))
      c[idx]={...params,c:ps}
      if(c[idx+1])c[idx+1]=hygiene(c[idx+1],ren)
      return {...n,c,introduced:false}
    }
    return {...n,c:c.map(x=>hygiene(x,ren)),introduced:false}
  }
  function literal(n){
    if(n.s!==undefined)return num(n.s)||/^[:"]/.test(n.s)||['nil','true','false'].includes(n.s)
    return n.k!=='list'&&n.c.every(literal)
  }
  function inserted(v,call){
    charge(call)
    if(v?.k)return traced(v,call.tr)
    const n={at:call.at,orig:call.orig,tr:call.tr}
    if(v instanceof Map)return {...n,k:'record',c:[...v].flatMap(([k,x])=>[inserted({token:k},call),inserted(x,call)])}
    if(Array.isArray(v))return {...n,k:'vector',c:v.map(x=>inserted(x,call))}
    if(v?.fn||v?.run||v?.name)fail('forbidden-computation',call)
    return {...n,k:'atom',s:display(v)}
  }
  function compute(n,slots,call){
    const he=new Map(helpers),hr=new Map(hvals)
    function rewrite(x){
      if(head(x)==='syntax'){
        const arg=slots.get(x.c[1]?.s)
        if(!arg||Array.isArray(arg))fail('syntax-slot',x)
        const key='$syntax'+ ++serial
        he.set(key,scheme(Y));hr.set(key,arg)
        return {...x,k:'atom',s:key,c:undefined}
      }
      if(x.k==='list'&&head(x)!=='if'&&!helpers.has(head(x))&&!['get','assoc'].includes(head(x)))fail('forbidden-computation',x)
      if(x.c)return {...x,c:x.c.map(rewrite)}
      if(slots.has(x.s)){
        const v=slots.get(x.s)
        if(Array.isArray(v)||!literal(v))fail('literal-required',Array.isArray(v)?call:v)
        return v
      }
      if(env.has(x.s)&&!he.has(x.s))fail('forbidden-computation',x)
      return x
    }
    checkingHelper=true;site=call;depth=0
    try{
      const tree=rewrite(traced(n,call.tr)),v=check(tree,he).f(hr)
      return inserted(v,call)
    }catch(ex){
      if(ex instanceof RangeError)fail('computation-depth',call)
      throw ex
    }finally{checkingHelper=false;site=null}
  }
  function template(m,call){
    const args=call.c.slice(1),count=m.ps.length-(m.rest?1:0)
    if(args.length<count||!m.rest&&args.length>count)fail('macro-arity',call)
    const slots=new Map(m.ps.map((k,i)=>[k,i===count?args.slice(i):args[i]]))
    const build=quotation(traced(m.body,call.tr),1,false,(x,splice,at)=>{
      if(!splice&&head(x)==='compute')return ()=>compute(x.c[1],slots,call)
      const v=slots.get(x.s)
      if(v===undefined||Array.isArray(v)!==splice)fail('splice-context',at)
      return ()=>v
    })
    return hygiene(build(null,call))
  }
  function expand(n){
    if(!n.c)return n
    const h=head(n)
    if(['quote','quasiquote','macro','form','type','typeclass','signature','define-for-syntax'].includes(h))return n
    if(h==='declarations')return n
    const m=macros.get(h)
    if(m){
      const f=frame(m,n)
      trace.push(f)
      const call=traced(n,join(m.node.tr,n.tr,[f]))
      if(++expansions>5000||call.tr.length>120)fail('computation-depth',call)
      if(m.template)return expand(template(m,call))
      const args=call.c.slice(1)
      if(args.length!==m.ps.length)fail('macro-arity',call)
      return {...call,domain:m,c:[call.c[0],...args.map((x,i)=>i===0&&m.capture?x:expand(x))]}
    }
    return {...n,c:n.c.map(expand)}
  }
  function declareMacro(n){
    const [op,header,...args]=n.c,[key,...slots]=header.c,name=key.s
    const ps=slots.map(x=>x.s)
    if(head(args[0])==='quasiquote'){
      const rest=ps.at(-1)==='...'
      if(rest)ps.pop()
      if(args[0].c.length!==2)fail('quote-arity',args[0])
      macros.set(name,{name,node:n,ps,rest,template:true,body:args[0].c[1]})
      return
    }
    const fields=parse(args[1]).fields,t=parse(args[3]),scope=new Map(env)
    if(fields.size!==ps.length||new Set(ps).size!==ps.length)fail('mismatch',args[1])
    const ts=ps.map((k,i)=>{
      if(!fields.has(':'+k))fail('mismatch',slots[i])
      const v=fields.get(':'+k);scope.set(k,scheme(v));return v
    })
    const body=check(expand(args[4]),scope,t)
    const m={name,node:n,ps,ts,body,t,capture:ts[0]?.h==='Symbol',form:op.s==='form'}
    macros.set(name,m)
    return r=>{m.r=new Map(r)}
  }
  function domainCall(n,e){
    const m=n.domain
    const xs=n.c.slice(1).map((x,i)=>{
      if(i===0&&m.capture)return constant(T('Symbol'),{token:binding(x)})
      return check(x,e,m.ts[i])
    })
    return expr(m.t,r=>{
      const scope=new Map(m.r)
      xs.forEach((x,i)=>scope.set(m.ps[i],x.f(r)))
      try{return m.body.f(scope)}
      catch(ex){
        if(ex.phase)throw {...ex,at:n.at,trace:join(n.tr,ex.trace)}
        throw ex
      }
    })
  }
  const steps=[]
  let group=[],signature
  function defineName(key,n){
    const k=binding(key)
    if(globals.has(k))fail('duplicate-definition',n)
    globals.add(k)
    return k
  }
  // Compute recursive components so acyclic neighbors may be polymorphic.
  function flush(){
    const pending=new Map(group.map(d=>[d.k,d])),stack=[]
    let index=0
    function visit(d){
      d.id=d.low=++index;stack.push(d);d.active=true
      function walk(n){
        const other=pending.get(n.s)
        if(other){
          if(!other.id){visit(other);d.low=Math.min(d.low,other.low)}
          else if(other.active)d.low=Math.min(d.low,other.id)
        }
        if(head(n)!=='quote')n.c?.forEach(walk)
      }
      walk(d.body)
      if(d.low!==d.id)return
      const batch=[]
      do{
        const item=stack.pop();item.active=false;batch.unshift(item)
      }while(batch[0]!==d)
      const outer=new Map(env)
      for(const f of batch){
        f.scheme=f.sig??scheme(V())
        env.set(f.k,f.scheme)
      }
      for(const f of batch){
        const s=f.scheme,expected=f.sig?copy(s.t,fresh(s.q,true)):s.t
        const start=obligations.length
        f.x=lambda(f.params,f.body,env,expected,f.n)
        f.cs=obligations.splice(start)
      }
      for(const f of batch){
        const start=obligations.length
        obligations.push(...f.cs)
        const s=general(f.x.t,outer,start,f.n)
        if(f.sig&&s.cs.length)fail('ambiguous-instance',f.n)
        env.set(f.k,f.scheme=f.sig??s)
      }
    }
    group.forEach(d=>{if(!d.id)visit(d)})
    if(group.length){
      const all=group
      steps.push(r=>{
        const closures=new Map(r)
        for(const d of all){
          const v=bound(d.scheme,d.x,closures,d.k)
          closures.set(d.k,v);r.set(d.k,v)
        }
      })
    }
    group=[]
  }
  function top(raw,next){
    const n=expand(raw),h=head(n),[,key,rhs,body]=n.c??[]
    if(h==='declarations'){
      n.c.slice(1).forEach((x,i)=>top(x,n.c[i+2]))
      return
    }
    if(h==='signature'||h===':'&&key?.s&&head(next)==='define'&&next.c[1].s===key.s){
      signature={key:key.s,s:poly(parse(rhs))}
      return
    }
    if(signature&&(h!=='define'||key.s!==signature.key))fail('mismatch',n)
    if(h==='define'&&(body||head(rhs)==='fn')){
      const k=defineName(key,n)
      group.push({n,k,params:body?rhs:rhs.c[1],body:body??rhs.c[2],sig:signature?.s})
      signature=null;return
    }
    flush()
    if(h==='type'||h==='error')return declareType(n)
    if(h==='typeclass')return declareClass(n)
    if(h==='instance'){steps.push(declareInstance(n));return}
    if(h==='service'){
      for(const sig of n.c.slice(2)){
        const k=key.s+'.'+sig.c[1].s,t=parse(sig.c[2]),out=t.a.at(-1)
        if(!out.errors)fail('mismatch',sig)
        out.req=join(out.req,[k]);ops.set(k,t)
        env.set(k,poly(t));values.set(k,callable((args,at)=>action(p=>invoke(p.get(':'+k),args,at)),k))
      }
      return
    }
    if(h==='macro'||h==='form'){
      const step=declareMacro(n)
      if(step)steps.push(step)
      return
    }
    if(h==='define-for-syntax'){
      const k=binding(key),t=V(),scope=mono(helpers,k,t)
      checkingHelper=true
      try{
        const x=lambda(rhs,body,scope,t,n)
        helpers.set(k,poly(t));hvals.set(k,x.f(hvals))
      }finally{checkingHelper=false}
      return
    }
    const isDef=h==='define'||n.domain?.form&&n.domain.capture
    const k=isDef?defineName(key,n):null
    const sig=signature?.s,start=obligations.length
    signature=null
    const x=check(h==='define'?rhs:n,env,sig?copy(sig.t,fresh(sig.q,true)):undefined,n)
    const s=general(x.t,env,start,n)
    if(isDef){
      env.set(k,sig??s)
      steps.push(r=>{r.set(k,bound(s,x,new Map(r)))})
    }else{
      if(s.cs.length)fail('ambiguous-instance',n)
      steps.push(r=>({type:printType(x.t),value:display(x.f(r))}))
    }
  }
  forms.forEach((n,i)=>top(n,forms[i+1]))
  flush()
  if(signature)fail('mismatch',forms.at(-1))
  let last={type:'Unit',value:'nil'}
  for(const step of steps)last=step(values)??last
  return last
}

const request=JSON.parse(readFileSync(0,'utf8'))
const results=request.cases.map(({id,source,trace:requested})=>{
  const trace=[]
  let actual
  try{
    actual=program(source,trace)
    if(requested??request.trace)actual.trace=trace
  }catch(ex){
    if(!ex.phase&&process.env.CLEANROOM_DEBUG)console.error(id,ex)
    actual={phase:ex.phase??'check',code:ex.code??'mismatch',at:ex.at??[1,1]}
    if(requested??request.trace)actual.trace=ex.trace??[]
  }
  return {id,actual}
})
process.stdout.write(JSON.stringify({version,implementation:'cleanroom-node24',results}))
