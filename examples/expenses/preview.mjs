// A preview compares automatic decisions and leaves reviewer notes untouched.
export function preview(app,source) {
  const original = app.project(app.source);
  const files = original.files.map(f=>f.path.endsWith("/policy.lisp") ? {...f,source} : f);
  const before = app.session.call("replay-batch",[app.model]);
  let changes;
  const report = app.session.reviseProject({...original,files},call=>{
    const after = call("replay-batch",[app.model]);
    changes = after.queue.flatMap((item,i)=>{
      const prior = before.queue[i];
      if (prior.status === item.status && String(prior.reasons) === String(item.reasons)) return [];
      return [`${item.id}: ${prior.status} → ${item.status} (${item.reasons.join(", ") || "no violations"})`];
    });
  });
  return {report,changes,undo:()=>app.session.reviseProject(original)};
}
