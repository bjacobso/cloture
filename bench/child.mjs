import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";

// Give the parent a real request. A child that inherits fd 0 would steal it.
const program = `
  import {readFileSync} from "node:fs";
  import {execFileSync,spawnSync} from "./scripts/child.mjs";
  const args=["-e",'const fs=require("node:fs");fs.writeSync(3,"report");process.stdout.write(fs.readFileSync(0))'];
  const opts={stdio:["inherit","pipe","pipe","pipe"],encoding:"utf8",timeout:3000};
  const child=spawnSync(process.execPath,args,opts);
  if(child.error) throw child.error;
  const echo=execFileSync(process.execPath,["-e",'process.stdout.write(require("node:fs").readFileSync(0))'],
    {input:"payload",encoding:"utf8",timeout:3000});
  console.log(JSON.stringify([child.status,child.stdout,child.output[3],echo,readFileSync(0,"utf8")]));
`;
const result=execFileSync(process.execPath,["--input-type=module","-e",program],
  {input:"parent",encoding:"utf8",timeout:10000});
assert.deepEqual(JSON.parse(result),[0,"","report","payload","parent"]);
