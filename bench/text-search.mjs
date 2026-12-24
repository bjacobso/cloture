import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createSession} from "../wasm/session.mjs";

const session = await createSession(readFileSync("build/forma-session-v1.wasm"));
try {
  const source = `(import "./text.lisp" [split index-of pad-left])
    (define pieces [s sep] (split s sep))
    (define find [s sep] (index-of s sep))
    (define pad [n] (pad-left "🙂" n "0"))`;
  const files = [{path:"/test.lisp",source},
    {path:"/text.lisp",source:readFileSync("preludes/text.lisp","utf8")}];
  session.project({format:"forma-source/v1",entry:"/test.lisp",files,preludes:[]});
  for (let i=0;i<64;i++) {
    const input = i.toString(2).replaceAll("0","🙂");
    assert.equal(session.call("pad",[i]), "0".repeat(Math.max(0,i-1))+"🙂");
    for (const sep of ["1","🙂","1🙂","11","🙂1🙂"]) {
      assert.deepEqual(session.call("pieces",[input,sep]), input.split(sep));
      const offset = input.indexOf(sep);
      const scalar = offset < 0 ? -1 : Array.from(input.slice(0,offset)).length;
      assert.equal(session.call("find",[input,sep]), scalar);
    }
  }
  console.log("320 split and index comparisons, 64 widths passed");
} finally { session.dispose(); }
