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

export function uiProject(name, source, prelude, sequence="") {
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

// A deliberately closed profile: only the two demo models can be persisted.
function checkModel(name, model) {
  if (name === "light" && typeof model === "boolean") return;
  if (name === "tasks" && fields(model, ["query","selected","tasks"]) &&
      typeof model.query === "string" && typeof model.selected === "string" &&
      Array.isArray(model.tasks) && model.tasks.every(t =>
        fields(t, ["id","letters","done"]) && typeof t.id === "string" &&
        typeof t.done === "boolean" && Array.isArray(t.letters) &&
        t.letters.every(s => typeof s === "string"))) return;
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
  constructor(openSession, prelude, name, sequence="") {
    Object.assign(this, {openSession, prelude, name, revisions:[], index:-1, log:[]});
    this.sequence = sequence;
  }
  get source() { return this.revisions[this.index]; }

  dependencies() {
    return digest(JSON.stringify(uiProject(this.name, "", this.prelude, this.sequence)));
  }

  async snapshot() {
    const {name, index, model} = this;
    const revisions = [...this.revisions];
    checkModel(name, model);
    const payload = JSON.stringify({name, revisions, index, model, dependencies:await this.dependencies()});
    if (utf8.encode(payload).length > 4 * 1024 * 1024) throw new Error("Workspace too large");
    return JSON.stringify({format:"forma-workspace/v1", payload, sha256:await digest(payload)});
  }

  async restore(saved) {
    if (typeof saved !== "string" || saved.length > 8 * 1024 * 1024) throw new Error("Invalid workspace");
    const envelope = JSON.parse(saved);
    if (!fields(envelope, ["format","payload","sha256"]) || envelope.format !== "forma-workspace/v1" ||
        typeof envelope.payload !== "string" || utf8.encode(envelope.payload).length > 4 * 1024 * 1024 ||
        await digest(envelope.payload) !== envelope.sha256) throw new Error("Invalid workspace");
    const data = JSON.parse(envelope.payload);
    if (!fields(data, ["name","revisions","index","model","dependencies"]) ||
        data.name !== this.name || data.dependencies !== await this.dependencies() ||
        !Array.isArray(data.revisions) || data.revisions.length > 30 ||
        !data.revisions.every(s => typeof s === "string") || !Number.isInteger(data.index) ||
        data.index < 0 || data.index >= data.revisions.length) throw new Error("Incompatible workspace");
    checkModel(this.name, data.model);
    const staged = new Workspace(this.openSession, this.prelude, this.name, this.sequence);
    staged.revisions = data.revisions;
    staged.model = data.model;
    await staged.apply(data.revisions[data.index], {index:data.index, retain:true});
    const previous = this.session;
    Object.assign(this, staged);
    previous?.dispose();
  }

  load(session, source) {
    session.project(uiProject(this.name, source, this.prelude, this.sequence));
  }

  async apply(source, {reset=false, index, retain=false} = {}) {
    const candidate = this.session ?? await this.openSession();
    try {
      const outline = candidate.outline(`${this.name}.lisp`, source);
      let model, rows;
      const report = candidate.reviseProject(uiProject(this.name,source,this.prelude,this.sequence), call => {
        const initial = call("init");
        model = reset || (!this.session && !retain) ? initial : call("ui-accept", [this.model]);
        rows = view({call}, model);
      });
      Object.assign(this, {session:candidate, model, rows, outline, report});
      if (index !== undefined) this.index = index;
      else if (source !== this.source) {
        this.revisions.splice(this.index + 1, Infinity, source);
        if (this.revisions.length > 30) this.revisions.shift();
        this.index = this.revisions.length - 1;
      }
    } catch (e) {
      if (candidate !== this.session) candidate.dispose();
      throw e;
    }
  }

  move(delta) {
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
