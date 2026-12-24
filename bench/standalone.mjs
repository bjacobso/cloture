import {execFileSync} from "node:child_process";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const env = Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith("FORMA_")));
// Compile each input in isolation. Run only the executable, without source
// files, so an unintended dependency on the generator checkout is visible.
export function compiled(source, observe = executable =>
  execFileSync(executable,{encoding:"utf8",timeout:10000,env}).trimEnd()) {
  const dir = mkdtempSync(join(tmpdir(),"forma-generated-"));
  const file = join(dir,"input.lisp"), exe = join(dir,"program");
  try {
    writeFileSync(file,source);
    execFileSync("scripts/build-native",[exe,file],{stdio:"pipe",timeout:120000,env});
    rmSync(file);
    return observe(exe,file);
  } finally { rmSync(dir,{recursive:true,force:true}); }
}
