// Both hosts receive the same files, including the checked UI contract.
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {uiProject} from "../../experiments/web/live.mjs";

const read = path => readFileSync(new URL(`../../${path}`,import.meta.url),"utf8");
export function deskSource() {
  const modules = ["examples/expenses/import","examples/expenses/decide","examples/expenses/policy",
    ...["money","days","text","delimited","dict","set","org","expenses"].map(n=>"preludes/"+n)]
    .map(n=>({path:`/${n}.lisp`,source:read(`${n}.lisp`)}));
  return {name:"examples/expenses/desk",source:read("examples/expenses/desk.lisp"),modules};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {name,source,modules} = deskSource();
  console.log(JSON.stringify(uiProject(name,source,read("experiments/ui/ui.lisp"),"","",modules)));
}
