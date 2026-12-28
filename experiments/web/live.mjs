import {packModel,unpackModel} from "./session.mjs";

const contract = `
(define ui-accept [m] (if true m (init)))
(signature ui-check (-> Event View))
(define ui-check [event] (view (ui-accept (update (init) event))))`;

// Expose normal module exports to subsequent, standalone REPL submissions.
const library = `(import "./preludes/sequence.lisp" :as seq)
(define empty? seq/empty?)
(define any? seq/any?)
(define every? seq/every?)
(define contains? seq/contains?)
(define distinct seq/distinct)
(define take seq/take)
(define drop seq/drop)
(define partition-by-test seq/partition-by-test)
(define flat-map seq/flat-map)
(define frequencies-by seq/frequencies-by)
(define group-by seq/group-by)`;

export function uiProject(name, source, prelude, sequence="", textLibrary="") {
  const files = [
    {path:"/ui.lisp", source:prelude},
    {path:`/${name}.lisp`, source},
    {path:"/contract.lisp", source:contract}
  ];
  const preludes = ["/ui.lisp", `/${name}.lisp`];
  if (sequence) {
    files.push({path:"/preludes/sequence.lisp", source:sequence}, {path:"/library.lisp", source:library});
    preludes.unshift("/library.lisp");
  }
  if (textLibrary) files.push({path:"/preludes/text.lisp",source:textLibrary});
  return {format:"forma-source/v1", entry:"/contract.lisp", preludes, files};
}

const utf8 = new TextEncoder();
const text = new TextDecoder("utf-8", {fatal:true, ignoreBOM:true});
const digest = async value => Array.from(new Uint8Array(
  await crypto.subtle.digest("SHA-256", utf8.encode(value))
), b => b.toString(16).padStart(2,"0")).join("");

function fields(record, names) {
  return record && typeof record === "object" && !Array.isArray(record) &&
    Object.keys(record).length === names.length && names.every(k => Object.hasOwn(record,k));
}

// Only known initializer types can enter the generated migration contract.
const taskTypes = new Set([
  "{:query String :selected String :tasks (Vector {:id String :title String :done Bool})}",
  "{:query String :selected String :tasks (Vector {:id String :letters (Vector String) :done Bool})}"
]);
function checkModel(name, model, extended=false) {
  if (name === "light" && typeof model === "boolean") return;
  const keys = ["query","selected","tasks"];
  if (extended && typeof model?.showDone === "boolean") keys.push("showDone");
  if (name === "tasks" && fields(model, keys) &&
      typeof model.query === "string" && typeof model.selected === "string" &&
      Array.isArray(model.tasks) && model.tasks.every(t =>
        typeof t?.id === "string" && typeof t.done === "boolean" &&
        ((fields(t, ["id","title","done"]) && typeof t.title === "string") ||
         (fields(t, ["id","letters","done"]) && Array.isArray(t.letters) &&
          t.letters.every(s => typeof s === "string"))))) return;
  throw new Error("Unsupported workspace model");
}
function slice(bytes, start, end) {
  return text.decode(bytes.subarray(start,end));
}

function view(session, model) {
  const rows = session.call("view", [model]);
  const keys = new Set();
  let fields = 0;
  for (const {key,kind,label,value,active} of rows) {
    if (!key || keys.has(key) || !["heading","field","toggle"].includes(kind) ||
        typeof key !== "string" || typeof label !== "string" ||
        typeof value !== "string" || typeof active !== "boolean" ||
        (kind === "field" && ++fields > 1))
      throw new Error(`Invalid widget ${key}`);
    keys.add(key);
  }
  return rows;
}

// Keep source revisions and one session with the active module graph.
export class Workspace {
  constructor(openSession, prelude, name, sequence="", textLibrary="", modules=[]) {
    Object.assign(this, {openSession, prelude, name, revisions:[], transitions:[], index:-1, log:[]});
    this.sequence = sequence;
    this.textLibrary = textLibrary;
    this.availableText = textLibrary;
    this.modules = structuredClone(modules);
  }
  get source() { return this.revisions[this.index]; }

  project(source,library=this.textLibrary) {
    const bundle=uiProject(this.name,source,this.prelude,this.sequence,library);
    bundle.files.push(...this.modules);
    return bundle;
  }

  dependencies(library=this.textLibrary) {
    return digest(JSON.stringify(this.project("",library)));
  }

  async snapshot() {
    const {name, index, model} = this;
    const revisions = [...this.revisions];
    const tokens=packModel(model);
    const modelType=this.session.inspect("workspace","(init)");
    this.session.call("ui-accept",[model]);
    const extended = this.transitions.some(Boolean) || (name==="tasks"&&typeof model?.showDone==="boolean");
    const legacy = extended || (name==="light"&&modelType==="Bool") || (name==="tasks"&&taskTypes.has(modelType));
    if(legacy) checkModel(name,model,extended);
    const history = extended ? {transitions:structuredClone(this.transitions)} : legacy ? {} : {modelType};
    const payload = JSON.stringify({name, revisions, index, model:legacy?model:tokens, ...history, dependencies:await this.dependencies()});
    if (utf8.encode(payload).length > 4 * 1024 * 1024) throw new Error("Workspace too large");
    return JSON.stringify({format:extended ? "forma-workspace/v2" : legacy ? "forma-workspace/v1" : "forma-workspace/v3", payload, sha256:await digest(payload)});
  }

  async restore(saved, {upgrade} = {}) {
    if (typeof saved !== "string" || saved.length > 8 * 1024 * 1024) throw new Error("Invalid workspace");
    const envelope = JSON.parse(saved);
    const extended = envelope?.format === "forma-workspace/v2";
    const generic = envelope?.format === "forma-workspace/v3";
    if (!fields(envelope, ["format","payload","sha256"]) || (!generic && !extended && envelope.format !== "forma-workspace/v1") ||
        typeof envelope.payload !== "string" || utf8.encode(envelope.payload).length > 4 * 1024 * 1024 ||
        await digest(envelope.payload) !== envelope.sha256) throw new Error("Invalid workspace");
    const data = JSON.parse(envelope.payload);
    const keys = ["name","revisions","index","model","dependencies"];
    if (extended) keys.push("transitions");
    if (generic) keys.push("modelType");
    if (!fields(data, keys) ||
        data.name !== this.name ||
        !Array.isArray(data.revisions) || data.revisions.length > 30 ||
        !data.revisions.every(s => typeof s === "string") || !Number.isInteger(data.index) ||
        data.index < 0 || data.index >= data.revisions.length) throw new Error("Incompatible workspace");
    if(generic) data.model=unpackModel(data.model);
    else checkModel(this.name, data.model, extended);
    if (extended) {
      if (this.name !== "tasks" || !Array.isArray(data.transitions) ||
          data.transitions.length !== data.revisions.length || data.transitions[0] !== null)
        throw new Error("Invalid migration history");
      for (const edge of data.transitions) {
        if (edge === null) continue;
        if (!fields(edge,["before","after"]) || typeof edge.after?.showDone !== "boolean")
          throw new Error("Invalid migration");
        checkModel(this.name,edge.before);
        checkModel(this.name,edge.after,true);
      }
    }
    const staged = new Workspace(this.openSession, this.prelude, this.name, this.sequence, this.availableText,this.modules);
    if (data.dependencies !== await staged.dependencies()) {
      // Replay earlier snapshots with their exact dependency set.
      if (this.name !== "tasks" || data.dependencies !== await staged.dependencies(""))
        throw new Error("Incompatible workspace");
      staged.textLibrary = "";
    }
    staged.revisions = data.revisions;
    staged.transitions = data.transitions ?? data.revisions.map(() => null);
    staged.model = data.model;
    try {
      await staged.apply(data.revisions[data.index], {index:data.index, retain:true});
      if(generic&&staged.session.inspect("workspace","(init)")!==data.modelType)
        throw Error("Incompatible workspace model type");
      if (upgrade !== undefined) await staged.apply(upgrade,{migrate:true});
    } catch (error) {
      staged.session?.dispose();
      throw error;
    }
    const previous = this.session;
    Object.assign(this, staged);
    previous?.dispose();
  }

  load(session, source) {
    session.project(this.project(source));
  }

  async apply(source, {reset=false, index, retain=false, migrate=false} = {}) {
    const candidate = this.session ?? await this.openSession();
    try {
      const outline = candidate.outline(`${this.name}.lisp`, source);
      let model, rows;
      const bundle = this.project(source);
      const previous = this.model;
      const edge = index === undefined || retain ? null : this.transitions[Math.max(index,this.index)];
      if (migrate) {
        const oldTasks = this.session?.inspect("migration","(init)");
        if (reset || index !== undefined || this.name !== "tasks" || !this.session ||
            !taskTypes.has(oldTasks))
          throw new Error("Migration requires the original task model");
        checkModel(this.name,previous);
        bundle.files.find(f => f.path === bundle.entry).source += `
(signature ui-migrate (-> ${oldTasks} Model))
(define ui-migrate [old] (migrate old))`;
      }
      const report = candidate.reviseProject(bundle, call => {
        const initial = call("init");
        if (migrate) {
          model = call("ui-accept",[call("ui-migrate",[previous])]);
          checkModel(this.name,model,true);
          if (typeof model.showDone !== "boolean") throw new Error("Migration requires showDone");
        } else {
          const input = edge ? (index < this.index ? edge.before : edge.after) : previous;
          model = reset || (!this.session && !retain) ? initial : call("ui-accept", [input]);
        }
        rows = view({call}, model);
      });
      Object.assign(this, {session:candidate, model, rows, outline, report});
      if (index !== undefined) {
        if (edge) edge[index < this.index ? "after" : "before"] = previous;
        this.index = index;
      }
      else if (source !== this.source) {
        this.revisions.splice(this.index + 1, Infinity, source);
        this.transitions.splice(this.index + 1, Infinity, migrate ? {before:previous,after:model} : null);
        if (this.revisions.length > 30) {
          this.revisions.shift();
          this.transitions.shift();
          this.transitions[0] = null;
        }
        this.index = this.revisions.length - 1;
      }
    } catch (e) {
      if (candidate !== this.session) candidate.dispose();
      throw e;
    }
  }

  move(delta) {
    if (Math.abs(delta) !== 1) throw new RangeError("Move one revision at a time");
    const index = this.index + delta;
    if (!Object.hasOwn(this.revisions, index)) throw new RangeError("No such revision");
    return this.apply(this.revisions[index], {index});
  }

  update(event) {
    const model = event ? this.session.call("update", [this.model, event]) : this.session.call("init");
    const rows = view(this.session, model);
    Object.assign(this, {model, rows});
  }

  record(source, message) {
    this.log.push(`› ${source}\n${message}`);
    if (this.log.length > 30) this.log.shift();
  }

  definition(name) {
    const form = this.outline.find(f => f.kind === "define" && f.name === name);
    if (!form) throw new Error(`No application definition named ${name}`);
    return slice(utf8.encode(this.source), form.start, form.end);
  }

  async evaluate(source, {dirty=false} = {}) {
    const command = source.trim();
    let result;
    if (command === ":help") {
      result = ":defs | :source NAME | :type EXPR | :compare EXPR | :changes\nEvaluate a single define to add or replace it. Other submissions run in a temporary session.";
    } else if (command === ":changes") {
      result = this.report;
    } else if (command.startsWith(":type ")) {
      result = this.session.inspect("repl", command.slice(6));
    } else if (command.startsWith(":compare ")) {
      if (!this.index) throw new Error("No previous revision");
      const previous = await this.openSession();
      try {
        this.load(previous, this.revisions[this.index - 1]);
        const expr = command.slice(9);
        result = `previous: ${previous.probe("repl", expr)}\ncurrent: ${this.session.probe("repl", expr)}`;
      } finally { previous.dispose(); }
    } else if (command === ":defs") {
      result = this.outline.filter(f => f.kind === "define").map(f => `${f.line}  ${f.name}`).join("\n");
    } else if (command.startsWith(":source ")) {
      result = this.definition(command.slice(8).trim());
    } else {
      const forms = this.session.outline("repl", source);
      if (forms.length === 1 && forms[0].kind === "define") {
        if (dirty) throw new Error("Run or discard your editor changes before redefining a name.");
        const {name,start,end} = forms[0];
        const old = this.outline.find(f => f.kind === "define" && f.name === name);
        const bytes = utf8.encode(this.source);
        const form = slice(utf8.encode(source), start, end);
        const next = old
          ? slice(bytes, 0, old.start) + form + slice(bytes, old.end)
          : `${this.source}\n${form}\n`;
        await this.apply(next);
        result = `${old ? "Replaced" : "Defined"} ${name}`;
      } else {
        result = this.session.probe("repl", source);
      }
    }
    this.record(source, result || "Evaluated");
    return result;
  }
}
