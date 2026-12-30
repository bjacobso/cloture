import assert from "node:assert/strict";
import {execFileSync, spawnSync} from "../scripts/child.mjs";
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync,
  symlinkSync, truncateSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("FORMA_")));
const dir = mkdtempSync(join(tmpdir(),"forma-resource-"));
const src = join(dir,"source");
const manifest = join(src,"app.json");
const app = join(dir,"app");
const spec = JSON.parse(readFileSync("examples/resource-app.json","utf8"));
const [about] = spec.resources;
const blob = {path:"/static/data.bin",source:"assets/data.bin",contentType:"application/octet-stream"};
const empty = {...blob,path:"/empty",source:"assets/empty"};
const assets = [about,blob,empty];
const data = Buffer.alloc(262144);
for (let i=0; i<data.length; i++) data[i] = i % 256;
const text = Buffer.from('π "quotes" $interpolation ${name} \\ \n');
function emit(resources,limits={}) {
  writeFileSync(manifest,JSON.stringify({...spec,resources}));
  const r = spawnSync("./forma",["emit-app","--manifest",manifest],
    {env:{...env,...limits},encoding:"utf8",timeout:10000,maxBuffer:2**21});
  if (r.error) throw r.error;
  return r;
}
function reject(files,diagnostic,limits) {
  const r = emit(files,limits);
  assert.equal(r.status,1,r.stderr);
  assert.equal(r.stdout,"");
  assert.match(r.stderr,diagnostic);
}
function run(path,limits={},twice=false) {
  const r = spawnSync(app,twice?[path,"again"]:[path],{cwd:dir,env:{...env,...limits},timeout:5000});
  if (r.error) throw r.error;
  assert.equal(r.signal,null);
  return r;
}
function check(asset,bytes,limits={},twice=false) {
  const r = run(asset.path,limits,twice);
  assert.equal(r.status,0,r.stderr.toString());
  assert.deepEqual(r.stdout,Buffer.concat([Buffer.from(asset.contentType+"\n"),bytes]));
}
try {
  mkdirSync(join(src,"assets"),{recursive:true});
  for (const file of [spec.program,...spec.preludes]) copyFileSync(join("examples",file),join(src,file));
  copyFileSync("examples/resource-host.blood.in",join(src,"host.blood.in"));
  writeFileSync(join(src,about.source),text);
  writeFileSync(join(src,blob.source),data);
  writeFileSync(join(src,empty.source),"");
  writeFileSync(join(src,"large"),"");
  truncateSync(join(src,"large"),2**30);
  writeFileSync(join(dir,"secret"),"not packaged");
  symlinkSync("../secret",join(src,"link"));
  symlinkSync("..",join(src,"outside"));
  symlinkSync("assets",join(src,"alias"));
  for (const source of ["","/etc/passwd","../secret","assets/../secret","./assets/about.txt",
    "assets//about.txt","assets\\about.txt","C:/secret","assets/%2e%2e/secret",".env","a\0b"])
    reject([{...about,source}],/invalid resource path/);
  for (const path of ["","/","relative","//about","/a/","/a//b","/../a","/%2f","/a?b","/a#b","/a\\b","/a\nb"])
    reject([{...about,path}],/invalid resource path/);
  for (const source of ["link","outside/secret","alias/about.txt"])
    reject([{...about,source}],/symlink|noncanonical/);
  reject([{...about,source:"missing"}],/cannot resolve|cannot inspect/);
  reject([{...about,source:"assets"}],/regular resource file/);
  reject([{...about,contentType:"text/plain\r\nHeader: injected"}],/content type/);
  reject([about,about],/duplicate resource path/);
  reject(Array(65).fill(empty),/resource count/);
  reject([{...about,source:"large"}],/exceeds 256 KiB/);
  reject([blob,{...blob,path:"/copy"},about],/combined resources exceed/);
  reject([blob],/resource staging/,{FORMA_TEMPORARY_BYTES:"4096"});
  reject([blob],/memory budget exhausted/,{FORMA_MEMORY_BYTES:"1024"});
  reject([blob],/resource output budget exhausted/,{FORMA_OUTPUT_BYTES:"1024"});
  console.log("Resource path, symlink, file kind, count, size and build budget checks passed");
  const generated = emit(assets);
  assert.equal(generated.status,0,generated.stderr);
  assert.equal(generated.stdout,emit(assets).stdout);
  assert.ok(!generated.stdout.includes("assets/data.bin"));
  execFileSync("scripts/build-app",[app,join(src,"host.blood.in"),"--manifest",manifest],{env});
  rmSync(src,{recursive:true});
  rmSync(join(dir,"secret"));
  assert.deepEqual(readdirSync(dir),["app"]);
  check(about,text);
  check(blob,data);
  check(empty,Buffer.alloc(0),{FORMA_OUTPUT_BYTES:"0",FORMA_TEMPORARY_BYTES:"0"});
  for (const path of ["/missing","/assets/about.txt","/ABOUT.TXT","/static/../about.txt","/%61bout.txt"]) {
    const r = run(path,{FORMA_MEMORY_BYTES:"0"});
    assert.equal(r.status,1);
    assert.equal(r.stdout.length,0);
    assert.match(r.stderr.toString(),/resource not found/);
  }
  console.log("Executable alone: version call, UTF-8, 256 KiB binary, empty file and exact lookup passed");
  for (const [key,n,diagnostic] of [
    ["FORMA_MEMORY_BYTES",32+about.contentType.length+text.length,/memory budget/],
    ["FORMA_TEMPORARY_BYTES",text.toString("base64").length,/resource decoding/],
    ["FORMA_OUTPUT_BYTES",text.length,/output budget/]
  ]) {
    check(about,text,{[key]:String(n)});
    check(about,text,{[key]:String(2*n)},true);
    for (const count of [1,2]) {
      const r = run(about.path,{[key]:String(n*count-1)},count===2);
      assert.equal(r.status,1);
      assert.equal(r.stdout.length,0);
      assert.match(r.stderr.toString(),diagnostic);
    }
  }
  console.log("Exact and one-byte-short memory, temporary and output limits passed for one and two reads");
} finally {
  rmSync(dir,{recursive:true,force:true});
}
