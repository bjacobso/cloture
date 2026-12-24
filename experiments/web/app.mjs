import {Workspace} from "./live.mjs";
import {createSession} from "../../wasm/session.mjs";

const panel = document.querySelector("section");
const byId = id => document.getElementById(id);
const error = document.querySelector("[role=alert]");
const source = byId("source"), expr = byId("expr");
const buttons = document.querySelectorAll("[data-app]");
const apps = new Map();
let current;
let scene;
function closeScene() {
  scene?.close();
  scene = undefined;
  byId("preview").classList.remove("scene");
  document.querySelector("canvas").hidden = true;
  byId("canvas").setAttribute("aria-pressed","false");
  for (const node of panel.children) node.removeAttribute("style");
}

// Keep keyed controls mounted so a Forma update preserves focus and selection.
function render() {
  const app = apps.get(current);
  const rows = app.rows;
  const keys = new Set(rows.map(row => row.key));
  for (const node of [...panel.children]) if (!keys.has(node.dataset.key)) node.remove();
  rows.forEach(({key,kind,label,value,active}, i) => {
    let node = [...panel.children].find(n => n.dataset.key === key);
    if (node?.dataset.kind !== kind) {
      node?.remove();
      node = document.createElement({heading:"h1",field:"input",toggle:"label",button:"button"}[kind]);
      Object.assign(node.dataset, {key,kind});
      if (kind === "field") {
        node.type = "search";
        node.oninput = () => dispatch(key, node.value);
      } else if (kind === "button") {
        node.onclick = () => dispatch(key,"");
      } else if (kind === "toggle") {
        const box = document.createElement("input");
        box.type = "checkbox";
        box.onchange = () => dispatch(key, "");
        node.append(box, document.createElement("span"));
      } else node.setAttribute("aria-live", "polite");
    }
    if (kind === "heading" || kind === "button") node.textContent = label;
    if (kind === "field") {
      node.setAttribute("aria-label", label);
      node.placeholder = label;
      if (node.value !== value) node.value = value;
    }
    if (kind === "toggle") {
      node.firstChild.checked = active;
      node.lastChild.textContent = label;
    }
    if (node !== panel.children[i]) panel.insertBefore(node, panel.children[i] ?? null);
  });
  byId("model").textContent = JSON.stringify(app.model, (_,v) =>
    typeof v === "bigint" ? String(v) : v, 2);
  if (scene) {
    try { scene.paint(panel, rows); }
    catch (e) { closeScene(); error.textContent = e.message; }
  }
}

function dispatch(target, value) {
  if (apps.get(current).busy) return;
  try { apps.get(current).update(target === undefined ? null : {target,value}); }
  catch (e) { error.textContent = e.message; }
  render();
}

const storageKey = () => `forma:source:v1:${current}`;
function controls() {
  const app = apps.get(current);
  const dirty = source.value !== app.source;
  byId("migration").hidden = current !== "tasks" || !dirty || !/\(define\s+migrate\s/.test(source.value);
  byId("discard").hidden = !dirty;
  byId("revision").textContent = `Revision ${app.index+1}/${app.revisions.length}${dirty ? " · Edited" : ""}`;
  byId("undo").disabled = dirty || app.index === 0;
  byId("redo").disabled = dirty || app.index === app.revisions.length-1;
}
function showLog() {
  const log = byId("log");
  log.textContent = apps.get(current).log.join("\n\n");
  log.scrollTop = log.scrollHeight;
}
function select(name) {
  if (current && apps.get(current).busy) return;
  if (current) Object.assign(apps.get(current), {draft:source.value, expression:expr.value});
  current = name;
  if (name === "desk" && scene) closeScene();
  byId("canvas").hidden = name === "desk";
  byId("imports").hidden = name !== "desk";
  for (const button of buttons) button.setAttribute("aria-pressed", button.dataset.app === name);
  const link = document.querySelector("a");
  link.href = `${name}.lisp`;
  link.textContent = `Original ${name}.lisp ↗`;
  const app = apps.get(name);
  byId("filename").textContent = `${name}.lisp`;
  source.value = app.draft ?? app.source;
  expr.value = app.expression ?? "(view (init))";
  error.textContent = "";
  controls();
  showLog();
  render();
}

async function run(delta=0, reset=false, submission=null, action="") {
  const app = apps.get(current);
  if (app.busy) return;
  app.busy = true;
  source.readOnly = true;
  for (const button of document.querySelectorAll("button")) button.disabled = true;
  const draft = source.value;
  const before = app.source;
  try {
    const key = `forma:workspace:v1:${current}`;
    if (action === "migrate") await app.apply(draft,{migrate:true});
    else if (action === "upgrade") await app.restore(localStorage.getItem(key),{upgrade:draft});
    else if (action) {
      if (draft !== before) throw new Error("Run or discard edits first.");
      if (action === "save") localStorage.setItem(key, await app.snapshot());
      else await app.restore(localStorage.getItem(key));
      app.record("Workspace", action === "save" ? "Saved locally" : "Resumed");
    } else if (submission !== null) await app.evaluate(submission, {dirty:draft !== before});
    else if (delta) await app.move(delta);
    else await app.apply(draft, {reset});
    if (delta || before !== app.source) source.value = app.source;
    if (submission === null || before !== app.source) error.textContent = "";
    render();
  } catch (e) {
    if (submission !== null) app.record(submission, e.message);
    else error.textContent = e.message;
  } finally {
    app.busy = false;
    source.readOnly = false;
    for (const button of document.querySelectorAll("button")) button.disabled = false;
    controls();
    showLog();
  }
}

function evaluate() {
  if (expr.value.trim()) run(0,false,expr.value);
}

async function asset(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(await response.text());
  return path.endsWith(".wasm") ? WebAssembly.compileStreaming(response) : response.text();
}

try {
  const [module, prelude, tasks, light, sequence, textLibrary] = await Promise.all(
    ["session.wasm","ui.lisp","tasks.lisp","light.lisp","sequence.lisp","text.lisp"].map(asset));
  for (const [name,text] of Object.entries({tasks,light})) {
    const app = new Workspace(() => createSession(module), prelude, name, sequence, name === "tasks" ? textLibrary : "");
    await app.apply(text);
    apps.set(name, app);
  }
  const desk = JSON.parse(await asset("desk.json"));
  const workspace = new Workspace(()=>createSession(module),prelude,desk.name,"","",desk.modules);
  await workspace.apply(desk.source);
  apps.set("desk",workspace);
  const dialog = byId("rules"), rules = byId("rules-source"), comparison = byId("comparison");
  let pending;
  byId("policy").onclick = () => {
    if (workspace.busy) return;
    rules.value = workspace.modules.find(f=>f.path.endsWith("/policy.lisp")).source;
    comparison.textContent = "";
    dialog.showModal();
  };
  byId("compare").onclick = async () => {
    if (workspace.busy) return;
    workspace.busy = true;
    try {
      const {preview} = await import("./preview.mjs");
      if (!dialog.open) return;
      pending = preview(workspace,rules.value);
      comparison.textContent = [...(pending.changes.length ? pending.changes : ["No changed decisions"]),
        "",pending.report].join("\n");
      rules.readOnly = byId("compare").disabled = true;
      byId("cancel-policy").textContent = "Undo and close";
    } catch (e) { comparison.textContent = e.message; }
    finally { workspace.busy = !!pending; }
  };
  dialog.oncancel = e=>{ e.preventDefault(); byId("cancel-policy").click(); };
  byId("cancel-policy").onclick = () => {
    try {
      if (pending) workspace.record("Undo policy preview",pending.undo());
      pending = undefined;
      workspace.busy = rules.readOnly = byId("compare").disabled = false;
      byId("cancel-policy").textContent = "Close";
      dialog.close();
      showLog();
    } catch (e) { comparison.textContent = e.message; }
  };
  async function loadBatch(input) {
    try {
      const value = await input;
      if (current !== "desk" || workspace.busy) return;
      if (workspace.model.queue.length && !confirm("Replace the queue and all review notes?")) return;
      error.textContent = "";
      dispatch("import",value);
    } catch (e) { error.textContent = e.message; }
  }
  byId("sample").onclick = () => loadBatch(asset("sample.txt"));
  byId("upload").onchange = e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) loadBatch(file.text());
  };
  for (const button of buttons) button.onclick = () => select(button.dataset.app);
  byId("canvas").onclick = async () => {
    if (scene) return closeScene();
    byId("canvas").disabled = true;
    try {
      const {openScene} = await import("./canvas.mjs");
      const canvas = document.querySelector("canvas");
      scene = await openScene(canvas);
      canvas.hidden = false;
      byId("preview").classList.add("scene");
      byId("canvas").setAttribute("aria-pressed","true");
      render();
    } catch (e) { error.textContent = `Canvas unavailable: ${e.message}`; }
    finally { byId("canvas").disabled = false; }
  };
  byId("reset").onclick = () => dispatch();
  byId("snapshot").onclick = () => run(0,false,null,"save");
  byId("resume").onclick = () => run(0,false,null,"resume");
  byId("migrate").onclick = () => run(0,false,null,"migrate");
  byId("upgrade").onclick = () => run(0,false,null,"upgrade");
  byId("apply").onclick = () => run();
  byId("restart").onclick = () => run(0,true);
  byId("undo").onclick = () => run(-1);
  byId("discard").onclick = () => {
    source.value = apps.get(current).source;
    error.textContent = "";
    controls();
  };
  byId("redo").onclick = () => run(1);
  byId("eval").onclick = evaluate;
  byId("defs").onclick = () => run(0,false,":defs");
  byId("edit-view").onclick = () => {
    expr.value = apps.get(current).definition("view");
    expr.focus();
  };
  byId("save").onclick = () => {
    try {
      localStorage.setItem(storageKey(), source.value);
      byId("revision").textContent = "Source saved locally";
    } catch (e) { error.textContent = e.message; }
  };
  byId("restore").onclick = () => {
    try {
      const saved = localStorage.getItem(storageKey());
      if (saved === null) throw new Error("No local source saved for this app.");
      if (source.value !== apps.get(current).source && !confirm("Replace the current draft?")) return;
      source.value = saved;
      controls();
      error.textContent = "";
    } catch (e) { error.textContent = e.message; }
  };
  source.oninput = controls;
  for (const field of [source,expr]) field.onkeydown = event => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      if (field === source) run(); else evaluate();
    }
  };
  for (const control of document.querySelectorAll("button,textarea")) control.disabled = false;
  select("tasks");
  document.querySelector("#status").textContent = "● Wasm running";
} catch (e) {
  document.querySelector("#status").textContent = "Load failed";
  error.textContent = e.message;
}
