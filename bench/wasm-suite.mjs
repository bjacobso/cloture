import {readFileSync} from "node:fs";
import {createSession} from "../wasm/session.mjs";

export async function withSuite(name,dependencies,exercise) {
  const entry=`bench/suites/${name}.lisp`;
  const files=[entry,"preludes/test.lisp",...dependencies].map(path=>
    ({path:`/${path}`,source:readFileSync(path,"utf8")}));
  const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
  try {
    session.project({format:"forma-source/v1",entry:`/${entry}`,files,preludes:[]});
    exercise((args,count)=>{
      const rows=session.call("checks",args);
      if(!Array.isArray(rows)||!count||rows.length!==count) throw Error(`${name}: expected ${count} checks`);
      for(const r of rows) if(r.passed!==true)
        throw Error(`${r.site}: ${r.name}: expected ${r.expected}, actual ${r.actual}`);
    });
  } finally { session.dispose(); }
}
