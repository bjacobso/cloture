import assert from "node:assert/strict";
import {measure,run} from "./action-cost.mjs";

const service="(service A (signature read (-> Int (Effect Int)))) ";
const seq="(do! [a (A.read 40)] (A.read a))";
const pure=`${service}(run-effect (provide {:A.read (fn [x] (+ x 1))} ${seq}))`;
const handled=`${service}(run-effect (handle {:A.read (fn [x] (succeed (+ x 1)))} ${seq}))`;
const explicit=`(define read [x] (succeed (+ x 1))) (run-effect (do! [a (read 40)] (read a)))`;
for(const [name,s] of Object.entries({pure,handled,explicit})) measure(name,s);
assert.throws(()=>run(handled,{requests:1}),/service request budget exhausted/);
assert.equal(run(handled,{requests:2}),"42");
assert.equal(run(explicit,{requests:0}),"42");
const forwarded="(handle {:A.read (fn [x] (A.read x))} (A.read 41))";
assert.throws(()=>run(service+`(run-effect ${forwarded})`),/unresolved effects.*A.read/);
assert.equal(run(service+`(run-effect (provide {:A.read (fn [x] (+ x 1))} ${forwarded}))`),"42");
assert.throws(()=>run(service+`(run-effect (handle {:A.read (fn [x resume] (resume x))} (A.read 42)))`),/expected .*got/);
const fault="(do! [a (A.read 0)] (succeed (quot a 0)))";
assert.throws(()=>run(service+`(run-effect (handle {:A.read (fn [x] (succeed 42))} ${fault}))`),/division by zero/);
const failed=`${service}(error Stop Int)
  (run-effect (catch (handle {:A.read (fn [x] (fail (Stop 42)))} ${fault})
                     (Stop e) (match e (Stop n) (succeed n))))`;
assert.equal(run(failed),"42");
console.log("Forwarding, request counts, fixed arity, success continuation and failure skip passed");
