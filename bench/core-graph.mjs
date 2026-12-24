// JSON Schema checks individual records. Check cross-record invariants
// separately before handing any node to an evaluator.
export function coreGraph({format,steps,nodes}) {
  if(format!=="forma-core/v1") throw Error("unsupported core format");
  const byId=new Map(nodes.map(n=>[n.id,n]));
  if(byId.size!==nodes.length) throw Error("duplicate node");
  const instances=new Set(steps.filter(s=>s.kind==="Instance").map(s=>s.id));
  const seen=new Set(), active=new Set();
  const pending=[];
  for(const [i,s] of steps.entries()){
    if(s.groupEnd && (s.groupEnd<i||s.groupEnd>=steps.length||s.kind!=="Define"))
      throw Error("invalid definition group");
    pending.push([s.id,false]);
  }
  while(pending.length){
    const [id,done]=pending.pop();
    if(done){active.delete(id);seen.add(id);continue;}
    if(seen.has(id)) continue;
    if(active.has(id)) throw Error("cyclic child reference");
    const n=byId.get(id);
    if(!n) throw Error(`missing node ${id}`);
    if(n.binding!==undefined && (n.tag!=="Lookup"||!byId.get(n.binding)?.type))
      throw Error(`${n.at}: invalid binding`);
    if(n.dispatch && (n.tag!=="Call"||n.dispatch.positions.some(p=>p>=n.children.length-1)||
      n.dispatch.instances.some(i=>!instances.has(i)))) throw Error(`${n.at}: invalid dispatch`);
    active.add(id);
    pending.push([id,true]);
    for(const child of n.children) pending.push([child,false]);
  }
  if(seen.size!==nodes.length) throw Error("unreachable node");
  return byId;
}
