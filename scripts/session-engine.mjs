import {execFileSync} from "./child.mjs";
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";

// The exchange import is supplied by the embedding host. Keep it out of
// the CLI and standalone Wasm packages, which have no such dependency.
export function buildEngine(target, args) {
  mkdirSync("build", {recursive:true});
  const dir = mkdtempSync("build/session-src-");
  const blood = process.env.BLOOD ?? "blood";
  try {
    for (const file of readdirSync(".")) {
      if (/^[\w-]+\.blood$/.test(file) && file !== "package.blood") copyFileSync(file, `${dir}/${file}`);
    }
    const entry = readFileSync("scripts/session.blood.in", "utf8");
    writeFileSync(`${dir}/exchange.blood`, entry.replace("TARGET_IS_WASM", String(target === "wasm")));
    const link = target === "wasm" ? `common: Link { ld_flags: ["--allow-undefined"] },` : "";
    const manifest = readFileSync("package.blood", "utf8").replace(/ffi:\s*Ffi\s*\{\s*symbols:\s*\[/,
      `ffi: Ffi { ${link} symbols: ["forma_exchange_v1", "forma_session_v1", `);
    writeFileSync(`${dir}/package.blood`, manifest);
    const env = {...process.env};
    if (target === "wasm") {
      // The default 1 MiB linear stack can trap in the evaluator before
      // reaching Forma's depth limit. Match the native session stack.
      const linker = env.BLOOD_WASM_LD || "wasm-ld";
      env.FORMA_WASM_LD = linker.includes("/") ? resolve(linker) : linker;
      env.BLOOD_WASM_LD = resolve(dir, "session-ld");
      writeFileSync(env.BLOOD_WASM_LD,
        '#!/bin/sh\nexec "$FORMA_WASM_LD" "$@" -z stack-size=8388608 --import-memory --export-memory --initial-memory=9437184\n', {mode:0o755});
    }
    execFileSync(blood.includes("/") ? resolve(blood) : blood,
      ["build", "forma.session_v1", ...args], {cwd:dir, env, stdio:["ignore","inherit","inherit"]});
  } finally {
    rmSync(dir, {recursive:true, force:true});
  }
}
