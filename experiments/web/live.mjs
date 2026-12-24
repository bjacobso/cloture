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

// Keep source revisions, not entire Wasm heaps. Rechecking the whole program
// also checks all callers of a changed function before replacing the live app.
export class Workspace {
  constructor(openSession, prelude, name, sequence="") {
    Object.assign(this, {openSession, prelude, name, revisions:[], index:-1, log:[]});
    this.sequence = sequence;
  }
  get source() { return this.revisions[this.index]; }

  load(session, source) {
    session.project(uiProject(this.name, source, this.prelude, this.sequence));
  }

  async apply(source, {reset=false, index} = {}) {
    const candidate = await this.openSession();
    try {
      const outline = candidate.outline(`${this.name}.lisp`, source);
      this.load(candidate, source);
      const initial = candidate.call("init");
      const model = reset || !this.session ? initial : candidate.call("ui-accept", [this.model]);
      const rows = view(candidate, model);
      const previous = this.session;
      Object.assign(this, {session:candidate, model, rows, outline});
      if (index !== undefined) this.index = index;
      else if (source !== this.source) {
        this.revisions.splice(this.index + 1, Infinity, source);
        if (this.revisions.length > 30) this.revisions.shift();
        this.index = this.revisions.length - 1;
      }
      previous?.dispose();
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
      result = ":defs | :source NAME | :type EXPR | :compare EXPR\nEvaluate a single define to add or replace it. Other submissions run in a temporary session.";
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
