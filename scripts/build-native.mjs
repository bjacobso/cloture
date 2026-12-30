import {execFileSync} from "./child.mjs";
import {resolve} from "node:path";
import {existsSync} from "node:fs";
import {buildEngine} from "./session-engine.mjs";

const mac = process.platform === "darwin";
if (!mac && process.platform !== "linux") throw new Error("Native sessions require macOS or Linux");
const archive = resolve("build/forma-engine.a");
buildEngine("native", ["--emit", "staticlib", "--emit-header", resolve("build/forma-engine.h"), "-o", archive]);
const output = `build/libforma-v1.${mac ? "dylib" : "so"}`;
execFileSync(process.env.CC ?? "cc", ["-std=c11", "-Wall", "-Wextra", "-Werror", "-O2", "-pthread",
  "-fPIC", "-Ibuild", "native/session.c", "native/isolated.c", archive, "-lm",
  ...(mac ? ["-dynamiclib", "-Wl,-exported_symbol,_forma_v1_*"] :
    ["-shared", "-ldl", "-Wl,--exclude-libs,ALL", "-Wl,-z,defs"]),
  "-o", output], {stdio:["ignore","inherit","inherit"]});
console.log(output);
// Scope allocator redirection to the isolated worker's copy of Blood.
const prefix = mac ? "_" : "";
const bounded = resolve("build/forma-bounded.a");
const symbols = ["malloc", "calloc", "realloc", "free", "posix_memalign", "mmap", "munmap"];
const objcopy = mac ? ["/opt/homebrew", "/usr/local"]
  .flatMap(root => ["llvm", "llvm@21"].map(pkg => `${root}/opt/${pkg}/bin/llvm-objcopy`))
  .find(existsSync) ?? "llvm-objcopy" : "objcopy";
execFileSync(process.env.OBJCOPY ?? objcopy, [
  ...symbols.flatMap(name => ["--redefine-sym", `${prefix}${name}=${prefix}bounded_${name}`]),
  archive, bounded,
], {stdio:["ignore","inherit","inherit"]});
const refs = new Set(execFileSync("nm", ["-u", bounded], {encoding:"utf8", maxBuffer:16*1024*1024})
  .split("\n").map(line => line.trim().split(/\s+/).at(-1)));
for (const name of [...symbols, "aligned_alloc", "memalign", "mmap64", "reallocarray", "valloc", "sbrk"]) {
  if (refs.has(prefix + name)) throw new Error(`Unbounded Blood allocator: ${name}`);
}
if (!refs.has(prefix + "bounded_malloc")) throw new Error("Missing bounded Blood allocator");
execFileSync(process.env.CC ?? "cc", ["-std=c11", "-Wall", "-Wextra", "-Werror", "-O2", "-pthread",
  "-Ibuild", "native/worker.c", bounded, "-lm", ...(mac ? [] : ["-ldl"]), "-o", "build/forma-worker-v1"],
  {stdio:["ignore","inherit","inherit"]});
