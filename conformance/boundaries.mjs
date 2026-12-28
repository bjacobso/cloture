import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createSession} from "../wasm/session.mjs";

const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
const path="α:a";
function reject(source,line,column,detail,code="general",frames=[]) {
  assert.throws(()=>session.load(path,source),e=>{
    const message=`${path}:${line}:${column}: ${detail}`+
      frames.map(f=>`\n  expanded ${JSON.stringify(f)}`).join("");
    assert.deepEqual(e.diagnostic,{message,detail,code,primary:{path,line,column},frames});
    return true;
  });
}
try {
  const unicode='; α\n(define café [] "🌿e\u0301")\n[(café) 失敗]';
  assert.deepEqual(session.outline(path,unicode),[
    {start:5,end:32,line:2,kind:"define",name:"café"},
    {start:33,end:49,line:3,kind:"expression",name:""}
  ]);
  reject(unicode,3,10,"unbound symbol 失敗","unbound");
  reject("(macro (m x) `(+ ~x 1)) (m false)",1,28,"expected Int, got Bool","general",
    [{name:"m",definition:"α:a:1:1",invocation:"α:a:1:25",arguments:["α:a:1:28"]}]);
  const params=Array.from({length:28},(_,i)=>`x${i}`).join(" ");
  assert.equal(session.inspect(path,`(fn [${params}] x26)`),
    "(-> a b c d e f g h i j k l m n o p q r s t u v w x y z t26 t27 t26)");
  assert.equal(session.inspect(path,"(fn [r] (get r :id))"),"(-> {:id a & b} a)");
  reject("(define go [x n] (if (= n 0) 1 (go [x] (- n 1)))) (go true 2)",1,1,"infinite type");
  const poly=readFileSync("examples/polymorphic-recursion.lisp","utf8");
  for(const [label,rows] of [["Missing","e f"],["Store.read","r s"]])
    reject(poly.replace(`(has ${label} ${rows})`,""),6,3,`missing has constraint for ${label}`);
  reject(poly.replace("next first)))","Store.read Store.read)))"),17,8,"no callback supplies Missing");
  assert.equal(session.load(path,poly),"[42 -1]");
  assert.equal(session.load(path,"(run-effect (descend [true] 1 step Store.read))"),"42");
  console.log("UTF-8 spans, diagnostic frames, normalized variables and recursive row constraints passed");
} finally { session.dispose(); }
