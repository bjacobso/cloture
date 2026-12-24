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
// The pinned web package normally omits text painted by a visible HTML
// editor. Keep the native text runs, including the IME preedit splice.
function adapt(path,from,to) {
  const input = read(path);
  const output = input.replace(from,to);
  if (output === input) throw Error(`Missing preview hook in ${path}: ${from}`);
  writeFileSync(path,output);
}
adapt(`${stage}/pkg/ui/web/surface.blood`,/    filter_non_editable_runs\(\n[\s\S]*?\n    \)/,
  `    s.runs.clear()
    for run in fb.runs { s.runs.push(run) }`);
execFileSync("bash", [`${stage}/tools/ui-preview/build.sh`,`${stage}/scene.blood`,out],{stdio:"inherit"});
const window = `${out}/window.js`;
adapt(window,"get dead()",`takeEvent() {
      const p = planes.input
      const size = Number(e.read_surface_event(handle,p.ptr,p.cap))
      if (!size) return null
      if (size > p.cap) {
        ensurePlane(p,size)
        if (Number(e.read_surface_event(handle,p.ptr,p.cap)) !== size) throw Error("Invalid event size")
      }
      return JSON.parse(decoder.decode(new Uint8Array(e.memory.buffer,p.ptr,size)))
    },
    setRows(rows) {
      const data = encoder.encode(JSON.stringify(rows))
      ensurePlane(planes.input, data.length)
      new Uint8Array(e.memory.buffer, planes.input.ptr, data.length).set(data)
      if (!e.read_surface_rows(handle, planes.input.ptr, data.length)) throw Error("Invalid widget data")
    },
    get dead()`);
const host = `${out}/host.js`;
adapt(host,/if \(typeof document !== 'undefined' && document.getElementById\('surface'\)\) \{[\s\S]*$/, "");
adapt(host,"load('surface.wasm')","load(new URL('surface.wasm',import.meta.url))");
adapt(host,"return teardown\n",`return Object.assign(teardown, {
      setRows(rows) { ui.setRows(rows); send() }
    })\n`);
adapt(host,"frame = ui.step(now, type, mods, a, b)",`frame = ui.step(now, type, mods, a, b)
      const event = ui.takeEvent()
      if (event) {
        ui.setRows(opts.update(...event))
        frame = ui.step(now)
      }`);
adapt(`${out}/render.js`,"c.role === ROLE.textField ? target : null","null");
