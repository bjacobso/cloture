import * as child from "node:child_process";

// Preserve explicit data and file descriptors. A synchronous build or
// benchmark with no request body must never read the caller's terminal.
function options(opts={}){
  const mode=opts.stdio??"pipe";
  const stdio=Array.isArray(mode)?[...mode]:[mode,mode,mode];
  if(opts.input===undefined&&(stdio[0]==="inherit"||stdio[0]==="pipe"||stdio[0]==null))
    stdio[0]="ignore";
  const env={...(opts.env??process.env),GIT_TERMINAL_PROMPT:"0",npm_config_yes:"true"};
  return {...opts,stdio,env};
}
export function execFileSync(command,args,opts){
  if(!Array.isArray(args))return child.execFileSync(command,[],options(args));
  return child.execFileSync(command,args,options(opts));
}
export function spawnSync(command,args,opts){
  if(!Array.isArray(args))return child.spawnSync(command,[],options(args));
  return child.spawnSync(command,args,options(opts));
}
// Long-lived protocol clients manage their own streams.
export const spawn=child.spawn;
