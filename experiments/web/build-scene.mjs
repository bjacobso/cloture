import {execFileSync} from "node:child_process";
import {cpSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";

const src = resolve(process.env.BLOOD_SRC || "build/.blood-src");
const rev = execFileSync("git", ["-C",src,"rev-parse","HEAD"], {encoding:"utf8"}).trim();
if (rev !== "2d107f137191b2c89b36998034017627a48fbf34") throw Error("Expected Blood v0.0.19");
const stage = resolve("build/.scene-src"), out = resolve("build/scene");
mkdirSync(stage,{recursive:true});
for (const dir of ["std","pkg/ui","pkg/abi","pkg/verify","tools/ui-preview"])
  cpSync(`${src}/${dir}`,`${stage}/${dir}`,{recursive:true});
const read = file => readFileSync(file,"utf8");
const desktop = read("experiments/blood-ui/desktop.blood.in");
const draw = desktop.match(/priv fn ui_draw\([\s\S]*?\n}/)?.[0];
if (!draw) throw Error("Missing desktop scene");
writeFileSync(`${stage}/scene.blood`, read("experiments/web/scene.blood.in") + "\n" +
  draw.replace("priv fn ui_draw(app: Desktop", "pub fn draw(app: Model"));
const frame = `${stage}/tools/ui-preview/frame.blood`;
if (read(`${stage}/scene.blood`).includes("Surface.open"))
  throw Error("Only the frame's open_surface may create a surface");
writeFileSync(frame,read(frame).replaceAll(/\bMsg\b/g,"UiMsg"));
execFileSync("bash", [`${stage}/tools/ui-preview/build.sh`,`${stage}/scene.blood`,out],{stdio:"inherit"});
const window = `${out}/window.js`;
writeFileSync(window,read(window).replace("get dead()",`setRows(rows) {
      const data = encoder.encode(JSON.stringify(rows))
      ensurePlane(planes.input, data.length)
      new Uint8Array(e.memory.buffer, planes.input.ptr, data.length).set(data)
      if (!e.read_surface_rows(handle, planes.input.ptr, data.length)) throw Error("Invalid widget data")
    },
    get dead()`));
