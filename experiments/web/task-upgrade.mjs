// A reproducible editor change shared by the snapshot and Chrome tests.
export function upgrade(source) {
  return source.replace("(type Model {","(type Model {:showDone Bool ")
    .replace('{:query ""','{:showDone true :query ""')
    .replace("(matches model.query task)","(if model.showDone (matches model.query task) (if task.done false (matches model.query task)))")
    + "\n(define migrate [old] {:query old.query :selected old.selected :tasks old.tasks :showDone false})";
}
