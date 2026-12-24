// Register trusted compiler output once. Callers receive a query function,
// never a database handle or a way to supply SQL at invocation time.
function fields(schema, role) {
  if (schema?.type !== "object" || schema.additionalProperties !== false ||
      !Array.isArray(schema.required) || !schema.properties)
    throw new TypeError(`Expected a closed ${role} record`);
  const entries = Object.entries(schema.properties);
  const required = new Set(schema.required);
  if (required.size !== entries.length || schema.required.length !== entries.length)
    throw new TypeError(`Expected required ${role} fields`);
  return entries.map(([name,field])=>{
    const nullable=Array.isArray(field?.type);
    const type=nullable ? field.type[0] : field?.type;
    if (!required.has(name) || !/^[A-Za-z_]\w*$/.test(name) ||
        !["integer","string","boolean"].includes(type) || Object.keys(field).length !== 1 ||
        (nullable && (field.type.length!==2 || field.type[1]!=="null")))
      throw new TypeError(`Unsupported ${role} field ${name}`);
    return [name,type,nullable];
  });
}

function bind(type,value,name) {
  if (type === "string" && typeof value === "string") return value;
  if (type === "boolean" && typeof value === "boolean") return value ? 1n : 0n;
  if (type === "integer") {
    if (Number.isSafeInteger(value)) return BigInt(value);
    if (typeof value === "bigint" && BigInt.asIntN(64,value) === value) return value;
  }
  throw new TypeError(`Invalid ${type} parameter ${name}`);
}

function decode(type,value,name) {
  if (type === "string" && typeof value === "string") return value;
  if (type === "integer" && typeof value === "bigint") return value;
  if (type === "boolean" && (value === 0n || value === 1n)) return value === 1n;
  throw new TypeError(`Invalid ${type} column ${name}`);
}

function prepareRows(db,artifact,{maxRows=1000,maxBytes=524288}={},write=false) {
  if (artifact?.format !== "forma-data/v1" || !artifact.value) throw new TypeError("Invalid query artifact");
  const {statement,name,handler,params,row} = artifact.value;
  if (typeof name !== "string" || !name || typeof handler !== "string" || !handler)
    throw new TypeError("Expected query name and handler");
  if (![maxRows,maxBytes].every(n=>Number.isSafeInteger(n) && n>=0)) throw new RangeError("Invalid SQL limits");
  const prefix=write ? /^\s*(INSERT|UPDATE|DELETE)\s/i : /^\s*SELECT\s/i;
  if (typeof statement !== "string" || !prefix.test(statement) ||
      /['"`;?@$[\]\0]|--|\/\*/.test(statement) || (write && !/\bRETURNING\s/i.test(statement)))
    throw new TypeError(write ? "Expected a single mutation with RETURNING" : "Expected a single parameterized SELECT");
  const inputs = fields(params,"parameter"), outputs = fields(row,"row");
  const placeholders = new Set(Array.from(statement.matchAll(/:([A-Za-z_]\w*)/g),m=>m[1]));
  if (placeholders.size!==inputs.length || inputs.some(([k])=>!placeholders.has(k)))
    throw new TypeError("SQL placeholders disagree with parameter schema");
  function prepare() {
    const query = db.prepare(statement);
    query.setAllowBareNamedParameters(false);
    query.setReadBigInts(true);
    const columns = query.columns().map(c=>c.name);
    if ((write && !columns.length) || columns.length!==outputs.length || outputs.some(([k])=>!columns.includes(k)))
      throw new TypeError("SQL columns disagree with row schema");
    return query;
  }
  let query=prepare();
  function* records(bindings) {
    // SQLite reset can surface the previous step error on the next reuse.
    // Discard the failed statement; never retry a write in this invocation.
    try {
      query??=prepare();
      yield* query.iterate(bindings);
    } catch (error) {
      query=undefined;
      throw error;
    }
  }
  function* select(args,signal) {
    signal?.throwIfAborted();
    if (!args || typeof args!=="object" || Array.isArray(args) || Object.keys(args).length!==inputs.length)
      throw new TypeError("Expected exact parameter record");
    let remaining=maxBytes;
    function charge(value) {
      remaining -= typeof value==="string" ? Buffer.byteLength(value) : 8;
      if (remaining<0) throw new RangeError("SQL byte budget exhausted");
    }
    const bindings = Object.create(null);
    for (const [key,type,nullable] of inputs) {
      if (!Object.hasOwn(args,key)) throw new TypeError(`Missing parameter ${key}`);
      const value = nullable && args[key]===null ? null : bind(type,args[key],key);
      charge(value);
      bindings[":"+key] = value;
    }
    let count=0;
    for (const record of records(bindings)) {
      signal?.throwIfAborted();
      if (count++>=maxRows) throw new RangeError("SQL row budget exhausted");
      const result=Object.create(null);
      for (const [key,type,nullable] of outputs) {
        const value=nullable && record[key]===null ? null : decode(type,record[key],key);
        charge(value);
        result[key]=value;
      }
      yield result;
    }
  }
  return {operation:`Sql.${name}`,handler,select};
}

// A yielded iterator must never share a connection with another invocation.
const busy=new WeakSet();
const registered=new WeakMap();
function reserve(db) {
  if (busy.has(db) || db.isTransaction) throw Error("SQL connection busy");
  busy.add(db);
}

// Legacy offline handler path. Effectful callers get raw checked rows from
// the service, then run their own continuations inside the same invocation.
export function prepareQuery(db,session,artifact,limits) {
  const {operation,handler,select}=prepareRows(db,artifact,limits);
  return (args,grants=[])=>{
    if (!Array.isArray(grants) || !grants.includes(operation)) throw Error(`Missing grant ${operation}`);
    reserve(db);
    try { return session.call(handler,[[...select(args)]]); }
    finally { busy.delete(db); }
  };
}

export function prepareSqlService(db,artifact,limits) {
  return prepareService(db,artifact,limits,false);
}

export function prepareSqlMutation(db,artifact,limits) {
  return prepareService(db,artifact,limits,true);
}

function prepareService(db,artifact,limits,write) {
  const {operation,select}=prepareRows(db,artifact,limits,write);
  if (operation==="Sql.Transaction") throw new TypeError("Reserved transaction grant");
  async function execute(args,{signal}) {
    if (args.length!==1) throw new TypeError(`Expected one parameter record for ${operation}`);
    const rows=[];
    try {
      for (const row of select(args[0],signal)) {
        rows.push(row);
        if (signal && rows.length%64===0) {
          await new Promise(resolve=>setImmediate(resolve));
          signal.throwIfAborted();
        }
      }
      return {value:rows};
    } catch (error) {
      // Only database execution errors are recoverable by the script.
      // Never return SQL text, connection paths or driver messages.
      if (error.code==="ERR_SQLITE_ERROR") return {error:"SqlFailure",value:error.code};
      throw error;
    }
  }
  async function standalone(args,context) {
    if (write) throw Error("SQL mutation requires a transaction");
    reserve(db);
    try { return await execute(args,context); }
    finally { busy.delete(db); }
  }
  registered.set(standalone,{db,operation,execute,write});
  return new Map([[operation,standalone]]);
}

// The host owns the boundary. Scripts cannot commit early, even if they
// recover a typed failure. Replay validates the same grants without SQLite.
export async function invokeSqlTransaction(db,session,name,args,options={}) {
  const {services=new Map(),grants=[],signal,replay,...limits}=options;
  if (!Array.isArray(grants) || !grants.includes("Sql.Transaction"))
    throw Error("Missing grant Sql.Transaction");
  const config={...limits,grants,signal,replay};
  if (replay!==undefined) return session.invokeAsync(name,args,config);
  if (typeof db?.isTransaction!=="boolean") throw new TypeError("Expected SQLite transaction state support");
  if (!(services instanceof Map)) throw new TypeError("Expected a SQL service Map");
  const scoped=new Map();
  let started=false;
  for (const [key,handler] of services) {
    const entry=registered.get(handler);
    if (!entry || entry.db!==db || entry.operation!==key)
      throw new TypeError(`Expected a registered SQL provider on this connection for ${key}`);
    scoped.set(key,async (values,context)=>{
      // Blood has preflighted the entry and checked the request budget.
      if (!started) {
        db.exec("BEGIN");
        started=true;
      }
      if (!db.isTransaction) throw Error("SQLite transaction ended unexpectedly");
      // A trigger or OR FAIL can leave partial updates on a failed statement.
      if (entry.write) db.exec("SAVEPOINT forma_write");
      const reply=await entry.execute(values,context);
      if (entry.write && db.isTransaction) {
        if (reply.error) db.exec("ROLLBACK TO forma_write");
        db.exec("RELEASE forma_write");
      }
      return reply;
    });
  }
  reserve(db);
  try {
    const result=await session.invokeAsync(name,args,{...config,services:scoped});
    if (signal?.aborted) throw Error("SQL execution cancelled");
    if (started && !result.error) {
      if (!db.isTransaction) throw Error("SQLite transaction ended unexpectedly");
      db.exec("COMMIT");
    }
    return result;
  } finally {
    try {
      if (started && db.isTransaction) db.exec("ROLLBACK");
    } finally { busy.delete(db); }
  }
}
