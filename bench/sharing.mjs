// Optional argument: a pre-sharing forma executable built with the same flags.
import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {load} from "./wasm.mjs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const wasm=process.argv.includes("--wasm")
  ? await WebAssembly.compile(readFileSync("build/forma.wasm")) : null;
const executables=process.argv.slice(2).filter(arg=>arg!=="--wasm");
const dir=mkdtempSync(join(tmpdir(),"forma-sharing-"));
const input=n=>`[${Array.from({length:n},(_,i)=>i).join(" ")}]`;
const fields=Array.from({length:48},(_,i)=>`:k${i} ${i}`).join(" ");
const record=`(reduce (fn [r n] (assoc r :k0 n)) {${fields}} ${input(900)})`;
const programs=[
  ["vector",`(count (reduce conj [] ${input(1200)}))`,"1200"],
  ["vector-fork",`(let [xs (reduce conj [] ${input(1200)}) a (conj xs 7) b (conj xs 8)]
    [(nth xs 777) (nth a 1200) (nth b 1200)])`,"[777 7 8]"],
  ["record",`(get ${record} :k0)`,"899"],
  ["record-fork",`(let [r ${record}
    a (assoc r :k0 7) b (assoc r :k0 8)] [(get r :k0) (get a :k0) (get b :k0) (get b :k47)])`,"[899 7 8 47]"]
];
try {
  for (const [name,source,expected] of programs) {
    const file=join(dir,`${name}.lisp`);
    writeFileSync(file,source);
    assert.equal(execFileSync("./forma",["run",file],{encoding:"utf8"}),expected+"\n");
    for (const exe of [...executables,"./forma"]) {
      const times=[];
      for (let i=0;i<9;i++) {
        const start=performance.now();
        const result=execFileSync(exe,[file],{encoding:"utf8"});
        times.push(performance.now()-start);
        assert.equal(result,expected+"\n");
      }
      console.log(`${name} ${exe}: ${times.sort((a,b)=>a-b)[4].toFixed(2)} ms median including startup`);
    }
    if (wasm) {
      // Separate instances prevent one program's high-water mark from
      // hiding another's growth. Linear memory includes parser and runtime.
      const run=await load(wasm);
      const initial=run.linearMemoryBytes;
      for (let i=0;i<3;i++) assert.equal(run(source),expected);
      const warm=run.linearMemoryBytes;
      const times=[];
      for (let i=0;i<9;i++) {
        const start=performance.now();
        const value=run(source);
        times.push(performance.now()-start);
        assert.equal(value,expected);
      }
      console.log(`${name} Wasm: ${times.sort((a,b)=>a-b)[4].toFixed(2)} ms warm median; linear bytes initial/warm/final ${initial}/${warm}/${run.linearMemoryBytes}`);
    }
  }
} finally { rmSync(dir,{recursive:true,force:true}); }
