# Native compilation and host adapters

[Forma v2](README.md) · Run commands from the repository root.

## Experimental native compilation

```sh
mkdir -p build
./forma emit-blood examples/factorial.lisp
scripts/build-native build/fact examples/factorial.lisp
./build/fact
# 3628800
FORMA_STEPS=98 ./build/fact
# examples/factorial.lisp:3:5: execution step budget exhausted
FORMA_STEPS=99 FORMA_MEMORY_BYTES=4162 FORMA_TEMPORARY_BYTES=11321 ./build/fact
# 3628800
```

The compiler accepts closed programs ending in an expression. It evaluates earlier expressions in order, including results of imported modules, and prints the final value. It supports first-class functions, mutual recursion, `if`, `let`, comparisons, `not` and checked `+`, `-`, `*`, `quot`. The script refuses to overwrite existing outputs.

`str` concatenates two values, using raw text for strings and the ordinary printer for other supported values. Constructing a string consumes memory and temporary bytes. Only printing the result uses the output allowance. Typed forms can capture `Symbol` arguments. To compile the library lending example and its three journeys:

```sh
scripts/build-native build/lending examples/lending.lisp
./build/lending
node bench/aot-domain.mjs
```

The benchmark compares standalone programs with `./forma run` and checks exact and one-unit-short execution budgets.

Functions can take and return immutable records. Use `get` for field access and `assoc` to replace or add a field on a copy. Records can contain integers, booleans, string literals, keywords and nested records. The [points example](examples/aot-records.lisp) returns the original and shifted points together:

```sh
scripts/build-native build/points examples/aot-records.lisp
./build/points
# {:start {:x 2 :y 3} :end {:x 42 :y 3} :moved true}
```

The native backend also supports immutable vectors, including vectors of records and nested vectors. `nth` uses zero-based indices. Negative indices, indices at or beyond the length, and `first` on an empty vector report `index out of bounds`. `count`, `reverse`, `concat` and `conj` preserve the original vector.

`map`, `filter` and `reduce` evaluate eagerly in source order. Pass a named function, a supported primitive such as `+`, or an inline `fn` that can read surrounding bindings. The [invoice example](examples/aot-vectors.lisp) filters paid invoices, extracts their amounts and sums them:

```sh
scripts/build-native build/invoices examples/aot-vectors.lisp
./build/invoices
# {:amounts [12 30] :total 42}
```

Functions can return closures, accept them as arguments, or store them in records and vectors. A closure saves its lexical bindings by value. The [closure example](examples/aot-closures.lisp) creates two adders with different offsets, passes one to `twice` and maps the other over a vector:

```sh
scripts/build-native build/closures examples/aot-closures.lisp
./build/closures
# {:answer 42 :shifted [11 12 13]}
```

Collection and closure programs use tagged values. Each lambda has a compiled body and a saved frame. Computed calls, constructors and collection callbacks share a dispatcher. Ordinary scalar functions retain direct `i64` and `bool` code generation.

The [effects example](examples/aot-effects.lisp) catches `Missing`, reads a fallback value and passes it to a second provider. Each operation consumes one request. All `run-effect` calls in an invocation share the request allowance.

```sh
scripts/build-native build/effects examples/aot-effects.lisp
FORMA_REQUESTS=2 ./build/effects  # 42
FORMA_REQUESTS=1 ./build/effects  # service request budget exhausted at Store.write
```

Generated executables read `FORMA_STEPS`, `FORMA_REQUESTS`, `FORMA_MEMORY_BYTES`, `FORMA_TEMPORARY_BYTES`, `FORMA_OUTPUT_BYTES` and `FORMA_DEPTH` at launch with the [interpreter defaults](EMBEDDING.md#execution-limits). Each invocation starts fresh. Invalid settings exit with status 2. Exhaustion exits with status 1 and a diagnostic on stderr. Set these variables when running the executable; the build command has its own compiler limits.

To keep the same logical allowances as `forma run`, the executable charges the recorded source sizes and compiler scratch cost once at startup. It embeds diagnostic paths and requires no source files at runtime. After source staging, the remaining compiler scratch is charged as one block. A failure in that block reports `during compilation` at the first input file; the interpreter can identify a more specific compiler phase and location. Runtime charges follow the executed expressions, including nested calls and the selected branch. Run `node bench/aot.mjs` to compare 103 programs, including exact limits and one-unit-short failures, plus 49 invalid program diagnostics.

### Linking an application to a Blood host

Use `scripts/build-app OUTPUT HOST ENTRY [PRELUDE ...] PROGRAM` to compile one named function from a declarations-only Forma module. The host is trusted Blood source defining `forma.main`. The [example host](examples/users-host.blood.in) loads the [compiled application](examples/aot-host.lisp) once and invokes `update` for two users:

```sh
mkdir -p build
scripts/build-app build/users examples/users-host.blood.in update examples/aot-host.lisp
./build/users
# 42
# -2
```

The first call reads a score and saves the incremented value. The second receives a declared `Missing` failure, catches it and returns the negated user ID without calling `Users.save`. The executable needs no Lisp files at runtime.

`forma.app.load(mut startup)` initializes constants and returns a reusable `App`. Call `forma.app.invoke(app, arguments, grants, mode, mut limits)` with `Vec<forma.Data>`, exact operation names and a `forma.HostMode`. The host chooses budgets separately for initialization and each call. The returned `forma.Invocation` contains the result and source-located events.

Each call validates its arguments and requires all grants in the checked signature before executing the function. The dispatcher checks permission again on each request. Extra grants confer no additional access. Local `provide` handlers take precedence, and nested `run-effect` calls remain isolated. Live replies and replay entries must match the operation's success type or a declared failure and its payload. Protocol errors bypass Lisp `catch`.

This build mode accepts fixed-arity functions returning a closed `Effect`.
Entry arguments, results, operation data and failure payloads support
`Unit`, `Int`, `Bool`, `String`, keywords, vectors, closed records and
`Nullable` over `Int`, `Bool` or `String`. JSON bodies, RPC and MCP
preserve explicit nulls. Required keys cannot be omitted. URL parameters
remain non-null scalars. `Optional` tags, floats and functions are outside
this data boundary. The compiler checks escaping local failures even
without RPC or MCP bindings.

Use pure Blood callbacks; external I/O callbacks and physical heap isolation
remain open. Compiled RPC calls accept a cancellation flag. Run
`node bench/linked.mjs` to compare journals and eight budget limits, and
`node bench/linked-data.mjs` for nullable contracts across three transports.

### Compiling multiple entry points

Use a [Forma application manifest](examples/users-app.json) to select the functions a host can call. Source paths are relative to the manifest. The compiler loads the preludes in order, then the program, and checks the declarations together.

```json
{
  "format": "forma-app/v1",
  "preludes": ["aot-host.lisp"],
  "program": "users-app.lisp",
  "entries": [
    {"name": "lookup", "grants": ["Users.find"]},
    {"name": "save-score", "grants": ["Users.save"]},
    {"name": "update", "grants": ["Users.find", "Users.save"]},
    {"name": "direct-update", "grants": ["Users.find", "Users.save"]},
    {"name": "ensure-score", "grants": ["Users.find", "Users.save"]},
    {"name": "version", "grants": []}
  ]
}
```

```sh
mkdir -p build
scripts/build-app build/users-app examples/manifest-host.blood.in --manifest examples/users-app.json
./build/users-app
# ["v1" {:score 41} 42]
```

The [host](examples/manifest-host.blood.in) loads the app once and calls `forma.app.invoke_named(app, name, arguments, grants, mode, mut limits)`. Only listed names are callable. Each manifest grant list must match the function's checked requirements exactly. Changing `lookup` to write data therefore requires an explicit manifest change. The build rejects duplicate, missing or unnecessary grants.

The host still supplies grants on every call. Each entry has separate operation and failure contracts, and each call gets a fresh journal. The example shares a three-request budget across `version` (zero requests), `lookup` (one) and `update` (two). Neither the manifest nor the Lisp files are needed at runtime. Use `./forma emit-app --manifest examples/users-app.json` to inspect the generated Blood module.

### Compiling adapter declarations from Forma

The [users API](examples/users-api.lisp) defines HTTP routes, RPC methods and MCP tools together. The [deployment manifest](examples/descriptor-app.json) selects the program, entry names and exact capability grants as before. Instead of `http`, `rpc` and `mcp` arrays, it selects a single Lisp value:

```json
"descriptor": {"source": "users-api.lisp", "binding": "UsersAPI"}
```

For example, this complete descriptor exposes `lookup` on all three transports:

```lisp
(import "../preludes/operations.lisp" [endpoint route status mcp-tool])

(endpoint Lookup lookup
  [(route "GET" "/users/:id" ["path:id"] [(status "Missing" 404)])]
  ["users.get"]
  [(mcp-tool "get_user" "Look up a user's score." ["id"])])

(define UsersAPI [Lookup])
```

`endpoint` is a [typed prelude form](preludes/operations.lisp). Its `EntryRef` slot checks a named, fixed-arity function returning `Effect` and captures its resolved name. Each vector can be empty. The same adapter validators check route argument positions, escaping failures, RPC names and tool schemas for both declaration paths. Unlisted handlers cannot be exposed. The host still grants capabilities on every invocation.

```sh
mkdir -p build
scripts/build-app build/users-api examples/http-host.blood.in --manifest examples/descriptor-app.json
./build/users-api
# 200 42
# 404 {"error":"Missing","payload":{"id":2}}
# 422 {"error":"Rejected","payload":{"score":-1}}
```

The build checks the whole descriptor module in a separate session seeded with the exported signatures. Only the selected vector and its dependencies execute. Helpers can compute names, paths and mappings. The evaluator has no service providers, and reachable effect expressions, including `run-effect` inside a helper, fail compilation. The compiler reads source imports using its ordinary module rules. Runtime code contains the generated bindings; the descriptor file and its helpers are build inputs only.

`FORMA_ELAB_STEPS` defaults to 100,000, subject to `FORMA_STEPS`. The phase inherits remaining compiler limits, with caps of 8 MiB logical memory, 16 MiB temporary storage, 256 KiB serialized descriptor data and 256 adapter bindings. These are logical limits. `node bench/elaboration.mjs` checks selection, isolation, rejection and generated code. `node bench/http.mjs` runs both builds against the same requests.

### Embedded static resources

The [resource manifest](examples/resource-app.json) adds this field to `forma-app/v1`:

```json
"resources": [
  {"path": "/about.txt", "source": "assets/about.txt", "contentType": "text/plain"}
]
```

```sh
mkdir -p build
scripts/build-app build/resources examples/resource-host.blood.in --manifest examples/resource-app.json
./build/resources /about.txt
# text/plain
# Forma v2 · Users
```

The [host](examples/resource-host.blood.in) calls `forma.app.resource(app, path, mut limits)` to obtain `Some(Resource)` with `content_type` and binary `bytes`, or `None` for an unknown path. Lookup is exact and case-sensitive. It never reads the filesystem or creates an HTTP route. The host controls which resources to serve.

`source` is relative to the manifest directory. `path` starts with `/` and must be unique. Both use slash-separated components of up to 128 ASCII letters, digits, dots, underscores or hyphens, without leading or trailing dots. The compiler rejects symlinks, nonregular files, traversal and URL escapes. Use a stable build directory: validation and reading are separate operations. Supply a bare media type such as `image/svg+xml`.

The package allows 64 files, 256 KiB per file and 512 KiB total, subject to compiler memory, temporary and generated output budgets. Resources are embedded as Base64. Each successful read charges the raw byte length plus the media type length and 32 bytes to logical memory, the encoded length to temporary storage and the raw length to output. The host accounts separately for any headers. `node bench/resources.mjs` deletes all build inputs before testing the executable and checks exact budget boundaries.

## In-memory HTTP routes

Add an `http` array to a `forma-app/v1` manifest to expose selected entries. The [HTTP example](examples/http-app.json) maps path, query and JSON body values to the three arguments of [adjust](examples/http-app.lisp):

```json
{
  "method": "POST",
  "path": "/users/:id",
  "entry": "adjust",
  "args": ["path:id", "query:add", "body"],
  "failures": [{"name": "Missing", "status": 404}, {"name": "Rejected", "status": 422}]
}
```

`POST /users/1?add=true` with `{"amounts":[2],"note":"bonus"}` calls `adjust` with the integer `1`, the boolean `true` and a `Change` record. The compiler checks argument positions against the entry signature, rejects overlapping routes for the same method and requires one 400–599 mapping for each failure that can escape the operation. A failure recovered by `catch` produces the operation's normal success response.

```sh
scripts/build-app build/http-demo examples/http-host.blood.in --manifest examples/http-app.json
./build/http-demo
# 200 42
# 404 {"error":"Missing","payload":{"id":2}}
# 422 {"error":"Rejected","payload":{"score":-1}}
```

The [Blood host](examples/http-host.blood.in) passes a `forma.HttpRequest` to `forma.app.http(app, request, grants, mode, mut limits)`. It receives a status, JSON body, content type and a separate service journal. The host supplies all authority. This adapter runs in memory and opens no socket.

- Methods: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`. Path and query parameters support `Int`, `Bool` and `String`. Percent decoding preserves `+` in paths and treats it as a space in queries.
- Supply at most one UTF-8 `application/json` body, on methods other than `GET`. Closed records require exactly their declared fields. Malformed, missing, repeated or unexpected arguments return 400.
- Missing grants return 403, unknown paths 404, unsupported methods on a known path 405 and unsupported media types 415. Targets over 8 KiB and bodies over 1 MiB return 414 and 413 respectively. The host must bound input buffering before constructing the request.
- Budget exhaustion and invalid provider replies propagate as `Problem` diagnostics. Request decoding and JSON encoding share the invocation budget. The host decides how to report infrastructure errors to a client.

Run `node bench/http.mjs` to compare the compiled HTTP adapter with `invoke_script_outcome` on the same checked sources. This interpreter API returns a declared failure name in `Invocation.error`, its payload in `value` and the events up to the failure. Existing `invoke_script` calls still report unhandled failures as diagnostics.

### Generating OpenAPI and a JavaScript client

Build the CLI and persistent Wasm module, then choose a new output directory:

```sh
./forma emit-http --manifest examples/descriptor-app.json
node scripts/generate-http.mjs examples/descriptor-app.json build/users-http
```

`emit-http` exports `forma-http/v1` after the same entry, grant and adapter checks used by `emit-app`. It skips application initialization. The [Forma prelude](preludes/openapi.lisp) runs in a bounded Wasm session with zero service requests. It projects paths, required parameters, bodies, success and failure envelopes, and positional client bindings. The [Node script](scripts/generate-http.mjs) assembles the dynamic dictionaries, groups errors sharing a status with `oneOf` and writes `openapi.json` (3.1) and `client.mjs`. The generated files contain no service grants or source paths.

```js
import {createClient} from "./build/users-http/client.mjs";
const users = createClient("https://api.example.com");
const response = await users.adjust(1, true, {amounts: [1, 1], note: "demo"});
console.log(response.status, await response.json());
```

Methods follow entry names and positional argument order. Repeated entries get numeric suffixes. The client accepts a Fetch-compatible function as its second constructor argument and returns the raw `Response`. JSON bodies use safe JavaScript integers; use a lossless decoder for large integer responses. The spec describes domain responses. Host authentication, infrastructure failures and socket serving remain deployment concerns. Generation accepts up to 256 routes and rejects conflicting names for the same templated path. `node bench/openapi.mjs` compares both declaration paths and sends requests to a compiled host through an in-memory transport.

### SQLite contacts executable

After building the CLI and session Wasm, run `node scripts/build-contacts.mjs`.
Copy `build/contacts.mjs` to a directory with Node 24 on `PATH`. This
executable script embeds the Wasm engine, Forma source, checked SQL
artifacts and host libraries. Supply a private database path and set
`CONTACTS_TOKEN` to a random 16–256 character URL-safe bearer token.

```sh
./contacts.mjs contacts.sqlite 8091
# In another terminal with the same token:
curl -H "Authorization: Bearer $CONTACTS_TOKEN" -H 'Content-Type: application/json' \
  -d '{"id":1,"name":"Ada"}' http://127.0.0.1:8091/contacts
curl -H "Authorization: Bearer $CONTACTS_TOKEN" http://127.0.0.1:8091/contacts/1
```

The loopback host grants `Sql.Transaction` and just `Sql.Create` or
`Sql.Find` for the route. POST accepts one row or an array of one or
two rows. Both inserts in a pair run in one Forma invocation. A duplicate
ID or name rolls back the transaction. `PRAGMA user_version` tracks the
table (1) and unique name index (2). Startup applies pending migrations
under `BEGIN IMMEDIATE` and refuses future versions. Back up the database
before upgrading. Resolve existing duplicate names before applying v2.

`node bench/contacts.mjs` copies only the executable, restarts it and
checks rollback and upgrade behavior. This example uses experimental
`node:sqlite`, one active invocation, safe integer IDs and an 8 KiB
request limit. It has no TLS or per-user policy.

### Serving the compiled app over HTTP

The [socket host](http/server.mjs) uses Node 24's HTTP/1 parser and dispatches each authorized request to a fresh compiled Blood process. The [example](examples/serve-http.mjs) binds only to `127.0.0.1` and prints its origin. Build the CLI and persistent Wasm module first. From the repository root, choose unused output paths:

```sh
mkdir -p build
scripts/build-app build/users-server examples/http-host.blood.in --manifest examples/descriptor-app.json
node scripts/generate-http.mjs examples/descriptor-app.json build/socket-client
export FORMA_HTTP_TOKEN="$(openssl rand -hex 32)"
node examples/serve-http.mjs build/users-server 8080 &
server_pid=$!
```

Once the listener prints its address, run this in the same shell:

```sh
node --input-type=module <<'JS'
import {createClient} from "./build/socket-client/client.mjs";
const users = createClient("http://127.0.0.1:8080", (url, init) => fetch(url, {
  ...init, headers: {...init.headers, Authorization: `Bearer ${process.env.FORMA_HTTP_TOKEN}`}
}));
const response = await users.adjust(1, true, {amounts:[2], note:"demo"});
console.log(response.status, await response.json()); // 200 42
JS
kill "$server_pid"
unset FORMA_HTTP_TOKEN
```

For another deployment, supply `createHttpServer({executable, authorize})` with a trusted local executable and a synchronous host policy. `authorize({method,target,authorization,peer})` returns an array of operation names for this request only. `[]` permits public routes. Returning `null` or throwing denies the request. The compiled host handles `--http-request` by calling `forma.app.http_worker(mode, limits)` with its own providers and budgets. Only the host creates the private stdin envelope. The worker receives the selected grants, method, target, content type and UTF-8 body. It never receives the bearer header. HTTP responses contain the adapter's status and JSON body; diagnostics and journals stay private.

Defaults: 16 simultaneous connections and workers, one request per connection, a 10-second absolute connection deadline, a 16 KiB HTTP parser limit, 64 headers, an 8 KiB target, a 1 MiB body and a 1 MiB worker response. Set `maxConnections`, `timeoutMs`, `maxBodyBytes` and `maxResponseBytes` on the server. Body and worker output caps cannot exceed 1 MiB. Declared and chunked bodies are bounded before dispatch. A disconnect or deadline kills an outstanding worker. A failed worker returns a generic 500 if the connection is still open.

This example uses plaintext loopback HTTP. Deploy TLS separately before sending credentials over a network. Each request pays process startup and initialization costs. State held only in the worker is discarded, and killing a worker cannot undo external writes. Run `node bench/socket.mjs` for real generated-client requests, parity with the in-memory adapter and limit tests.

#### Native Blood listener

The same `build/users-server` executable can serve directly. With `FORMA_HTTP_TOKEN` set as above, run `build/users-server --listen 8080`. Omit the port for an ephemeral loopback port. The example requires a URL-safe token of 16–256 characters and compares bearer credentials using `std.crypto.ct_eq`.

The [native listener](scripts/http-socket.blood.in) loads the compiled application once and handles one active connection at a time. `serve_http` takes a `SocketConfig`, a policy receiving `(method, target, authorization, policy_data)`, a provider factory and a budget template. Return `.None` to deny or `.Some(grants)` to authorize before reading the body. Each dispatch creates fresh grants, provider mode, budget, journal and cancellation flag. The process and any external provider state persist. Use a trusted, fast policy and cooperative providers.

This plaintext HTTP/1.1 subset accepts ASCII request lines and headers, UTF-8 bodies, `Content-Length`, plain chunked framing and `100-continue`. It closes after one request. It rejects chunk extensions, trailers, content encodings and conflicting framing. Defaults are a listen backlog of 16, 16 KiB for the request line and headers together, 64 fields, an 8 KiB target, 64 KiB of chunk framing, and 1 MiB each for body and application response. Transport errors use a separate small JSON envelope.

The 10-second deadline starts at accept. A concurrent watcher signals cancellation on disconnect, additional input or timeout during dispatch. Use `std.tasks.PoolTasks` with at least two workers. A timeout can close the socket without a response. Blocking providers can stall the listener; cancellation cannot undo writes. For direct compiled calls, `forma.app.http_cancel` and `forma.app.invoke_named_cancel` accept a final `Atomic<bool>` argument.

`node bench/socket.mjs` compares both listeners with in-memory execution. `node bench/socket-perf.mjs` measures startup, sequential loopback throughput and idle listener RSS.

## In-memory unary RPC

The [same manifest](examples/http-app.json) exposes `lookup` through `"rpc": [{"method":"users.get","entry":"lookup"}]`. Method names must be unique and target listed entries. The compiler derives argument, success and escaping failure types from each entry.

These are two independent exchanges using Forma's JSON messages:

```json
{"id":"a","method":"users.get","args":[1]}
{"id":"a","method":"users.get","success":{"score":40}}
{"id":"b","method":"users.get","args":[2]}
{"id":"b","method":"users.get","failure":{"name":"Missing","payload":{"id":2}}}
```

Use `forma.app.rpc` for structured `RpcRequest` and `RpcResponse` values. For JSON, the client calls `forma.encode_rpc_request`, the server calls `forma.app.rpc_json(app, text, grants, mode, mut limits, cancel)`, and the client checks `packet.json` with `forma.app.rpc_reply(app, request, packet.json, mut client_limits, cancel)`. The client checks the ID, method and payload against the original request and compiled contract. Messages are limited to 1 MiB. Grants come from the server and `packet.events` stays with the host. Invalid messages, denied grants, cancellation and exhausted budgets raise `Problem`.

Pass a fresh `Atomic.new<bool>(false)` for each call. Setting it to true requests cooperative cancellation during validation, compiled execution and service dispatch. A `.Controlled` provider receives the same flag. JSON conversion checks cancellation at message boundaries. A running callback must cooperate; cancellation cannot undo completed service calls. Run `node bench/http.mjs` for the shared HTTP, RPC and direct invocation tests.

## MCP tools

The [application manifest](examples/http-app.json) selects tools independently of HTTP routes and RPC methods. For example:

```json
{"mcp":[{"name":"get_user","entry":"lookup","description":"Look up a user's score.","args":["id"]}]}
```

`args` names the entry parameters in signature order. Clients send a JSON object in any field order. The compiler generates closed input and output schemas from the checked types, including only failures that can escape the entry. Tool and parameter names use 1–128 ASCII letters, digits, dots, underscores or hyphens.

```sh
mkdir -p build
scripts/build-app build/tools examples/http-host.blood.in --manifest examples/http-app.json
./build/tools --mcp <<'EOF'
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","clientInfo":{"name":"demo","version":"1"},"capabilities":{}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":2,"method":"tools/list"}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"get_user","arguments":{"id":2}}}
EOF
```

The last response has `isError: true` and `structuredContent` equal to `{"failure":{"name":"Missing","payload":{"id":2}}}`. With `id: 1` in `arguments`, it returns `{"success":{"score":40}}`. Each result includes the same JSON as text. The host retains service journals. Discovery filters by current grants, and calls check grants again. An unavailable tool or invalid arguments produce JSON-RPC error `-32602` before execution.

For in-memory use, keep one `forma.McpSession {}` per connection. Call `forma.app.mcp_json(app, mut session, text, grants, mode, mut limits, cancel)` for each message. An empty `packet.json` means no response. The adapter accepts up to 1 MiB per input message. Budget exhaustion, cancellation and invalid provider replies propagate as host diagnostics.

The [stdio example](examples/http-host.blood.in) runs one active tool
with a concurrent reader and requires at least two task workers. Each
tool gets a fresh compiled app and cancellation flag. The reader owns
the initialization state. While a tool runs it passes cancellation
notifications to `forma.cancel_mcp`. Only the matching ID and kind
(`McpId.Number` or `McpId.Text`) signal the worker. A cancelled tool
suppresses its pending reply; a reply already sent cannot be recalled.
Providers must cooperate. Send cancellation before the next ordinary
request: the reader buffers that request and joins the tool before
reading further. This transport does not multiplex simultaneous calls.
`python3 bench/mcp-cancel.py` exercises an active provider and retry.
`node bench/http.mjs` compares all three adapters with direct calls.

## Typed SQLite queries

The [SQL prelude](preludes/sql.lisp) connects a named parameter record and row type to a checked Forma function. The [example](examples/sql.lisp) uses `active-names` from [sql-model.lisp](examples/sql-model.lisp):

```lisp
(sql-query Customers CustomerFilter CustomerRow (Vector String) active-names
  "SELECT id, name, active FROM customers WHERE team = :team AND id >= :minimum ORDER BY id")
```

```sh
./forma emit-json examples/sql-model.lisp examples/sql.lisp
# With build/forma-session-v1.wasm and Node 24:
node bench/sql.mjs
node bench/sql-nullable.mjs
node bench/sql-transactions.mjs
```

Blood verifies the handler takes `(Vector CustomerRow)` and returns `(Vector String)`. The [Node adapter](sql/sqlite.mjs) prepares a trusted query artifact against a host-owned SQLite database, checks named placeholders and result column names and validates each row. The model requests rows through an ordinary typed service:

```lisp
(error SqlFailure String)
(service Sql
  (signature Customers (-> CustomerFilter (Effect (Vector CustomerRow) [SqlFailure]))))

(define customer-names [params]
  (effect (active-names (await (Sql.Customers params)))))
```

With the model loaded in a Wasm session, register the exported artifact and grant the operation per invocation:

```js
import {prepareSqlService} from "./sql/sqlite.mjs";

const services = prepareSqlService(db, artifact);
const grants = ["Sql.Customers"];
const args = [{team: "red", minimum: 1}];
const result = await session.invokeAsync("customer-names", args, {grants, services});
const replayed = await session.invokeAsync("customer-names", args, {grants, replay: result.events});
```

The journal records rows before `active-names` runs. Replay runs the Forma handler again without a database. SQLite execution errors with code `ERR_SQLITE_ERROR` become `SqlFailure` with that code as payload. `available-names` shows how to catch it. Registration failures, invalid rows, exhausted limits and cancellation are host diagnostics. With an `AbortSignal`, the provider yields every 64 rows; one synchronous SQLite step cannot be interrupted. The older `prepareQuery(db, session, artifact)` helper still supports direct offline row handling without a journal.

Register only trusted artifacts and handlers. The SQL subset check is not a security sandbox. Use a read-only database connection for reads. Read services accept a single SELECT with `:name` parameters, closed records of `Int`, `String` and `Bool` (SQLite 0/1), and no nulls. The defaults are 1,000 rows and 512 KiB of scalar values per query. These limits do not bound SQLite's internal work.

### Nullable SQLite fields

`(Nullable String)`, `(Nullable Int)` and `(Nullable Bool)` accept a scalar or `nil`. Each key remains required. The [contact model](examples/sql-nullable-model.lisp) uses nullable parameters to disable individual filters in its [query](examples/sql-nullable.lisp):

```lisp
(signature contact-labels (-> (Vector ContactRow) (Vector String)))
(define contact-labels [rows]
  (map (fn [row] (nullable-or row.nickname "anonymous")) rows))
```

`nullable-or` evaluates both arguments and selects the fallback only for `nil`. Zero, `false` and `""` pass through. SQL `NULL` travels as JavaScript `null` in parameters, rows and journal events. JSON Schema exports a required nullable string as `{"type":["string","null"]}`. Use `(Optional T)` for an omittable key outside SQL. SQLite bindings require every named parameter.

### Scoped SQLite transactions

Use a dedicated writable Node 24 `DatabaseSync` connection. Export the [rename artifact](examples/sql-rename.lisp) with `./forma emit-json examples/sql-model.lisp examples/sql-rename.lisp`. `prepareSqlMutation` accepts a trusted `UPDATE`, `INSERT` or `DELETE` with `RETURNING`. It checks the bindings and rows just like a read service.

```js
import {invokeSqlTransaction, prepareSqlMutation, prepareSqlService} from "./sql/sqlite.mjs";

const services = new Map([
  ...prepareSqlService(db, artifact),
  ...prepareSqlMutation(db, renameArtifact)
]);
const grants = ["Sql.Transaction", "Sql.Rename", "Sql.Customers"];
const args = [{id: 1, name: "Grace"}, {team: "red", minimum: 1}];
const result = await invokeSqlTransaction(db, session, "rename-and-list", args, {grants, services});
const replay = await invokeSqlTransaction(null, session, "rename-and-list", args,
  {grants, replay: result.events});
```

The host scopes one transaction to one invocation. It checks `Sql.Transaction` and Blood preflights every required operation before the first provider opens the transaction. Writes require this wrapper. Only registered SQL services on the same connection can participate. The adapter rejects overlapping use and existing transactions. Keep direct access to the connection exclusive until the promise settles.

Successful completion commits after result and journal validation. An escaping typed failure returns its outcome after rollback. A caught SQL failure rolls back that statement to a savepoint, so earlier writes can still commit. Cancellation, exhausted limits, invalid rows, unexpected transaction loss and commit errors reject the invocation. Cleanup rolls back any remaining transaction. Cancellation is cooperative; a synchronous SQLite step or commit cannot be interrupted.

Journals record dispatched operations, including writes later rolled back. Replay requires the same grants and performs no database work. A journal alone is not proof of a committed write.
