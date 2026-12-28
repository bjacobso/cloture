# Forma native ABI v1

Build from the repository root with `node scripts/build-native.mjs`. Include
`native/forma.h` and link against `build/libforma-v1.dylib` or `build/libforma-v1.so`.
Only the `forma_v1_*` functions are public. The Blood archive and generated
engine header in `build/` are internal.

1. `forma_v1_open()` starts a worker and returns an opaque handle, or `NULL` on failure.
2. `forma_v1_request(handle, bytes, length, &reply, &size)` blocks until completion.
   Keep the request valid until return. Copy the reply before another request or
   disposal. Both buffers use byte lengths, with no terminating NUL.
3. `forma_v1_close(&handle)` joins the worker, frees session storage and clears
   the handle. Do not reuse aliases of a closed handle.

Serialize access to each handle, including copying replies and closing, with
one exception: another thread may call `forma_v1_cancel(handle)` during
`forma_v1_request`. Never race close. It returns 1 if it signalled a running
request. Cancellation takes effect at the next cooperative checkpoint.
A short request can finish first. Signals do not carry over to later calls
or isolated recovery. Rebuild the library and isolated worker together.
Separate handles can run concurrently. Close all handles before unloading the library.
The default `forma_v1_open()` reserves an 8 MiB thread stack and three 1 MiB
buffers, plus runtime allocations on the host heap. Use trusted scripts.

## Isolated workers

Use `forma_v1_open_isolated("/absolute/path/to/forma-worker-v1", 64u << 20)`
instead of `forma_v1_open()` for a separate process with a 64 MiB engine heap.
Supply a trusted executable from the same build. The Python equivalent is
`Session(physical_memory_bytes=64 << 20)`. A missing worker or insufficient
startup space fails creation. The ceiling is fixed for the session lifetime.
`forma_v1_heap_bytes(handle)` reports live engine mappings after the last
exchange, or zero for a null handle or in-process session.

The build uses `nm` and `llvm-objcopy` on macOS or `objcopy` on Linux
(`OBJCOPY` overrides the path). Only the worker's Blood archive redirects
allocation and mapping calls to [page-backed storage](worker.c). The worker
charges entire live mappings, including headers, page rounding, retained
definitions and both 1 MiB exchange buffers. Resizing requires space for
both blocks. Allow room for allocator overhead; even small allocations may
occupy a page. The cap excludes process stacks, code, system library internals,
IPC and host memory. This API provides neither an RSS limit nor a sandbox.
The Linux spawn path requires glibc 2.34 or later and remains unverified.

On allocation failure, the worker exits. The [host](isolated.c) reaps it,
starts a replacement and synchronously replays acknowledged offline loads
with their original limits. Calls and failed loads are excluded. Recovery
costs grow with the load history. The host separately bounds encoded history
plus record headers to the same byte allowance, in addition to its 1 MiB
reply buffer. If a new load cannot be recorded, the host restores the prior
state. Unexpected worker failure or unsuccessful recovery returns
`FORMA_V1_STOPPED`. The host must allow the library to reap its own children.

The Python adapter marks every 30th consecutive file or project revision
with the optional `checkpoint` field (positive multiple of 30, unsigned
32-bit revision number). Such requests rebuild from the complete source.
After successful allocation of the new record the isolated host discards
earlier records. A full `project` also replaces the recovery log. Raw
clients omitting `checkpoint` still get periodic arena rebuilds but retain
the earlier recovery records until a marked checkpoint or full project load.

## Requests

The [read-only operations](../EMBEDDING.md#read-only-session-operations)
`outline`, `inspect` and `probe` use the same request as `load` with `op`
changed. `outline` returns a JSON array; the others return UTF-8 text.

Both the native and Wasm hosts send UTF-8 JSON. A load uses `name` as its
diagnostic path and returns the last printed value as UTF-8, possibly empty:

```json
{"op":"load","name":"lib","source":"(define inc [x] (+ x 1))","args":[],"limits":[1000000,10000,128,67108864,1048576,100000,128,1000000]}
```

On that same handle, this call returns the JSON array `["i42"]`:

```json
{"op":"call","name":"inc","source":"","args":["i41"],"limits":[1000000,10000,128,67108864,1048576,100000,128,1000000]}
```

The fields above are required. An optional `structured: true` requests JSON diagnostics on engine errors that fit the response buffer. See [diagnostic fields](../EMBEDDING.md). Omit it for legacy text errors. `limits` begins with eight unsigned 32-bit integers:
steps, service requests, evaluation depth, logical memory bytes, output bytes,
parser nodes, parser depth and checker steps. Append two unsigned 32-bit
integers for lowering steps and expansion steps, in that order. An optional
eleventh integer sets solver steps. A twelfth sets cumulative temporary bytes,
including argument conversion and response encoding. The engine accepts lengths
8, 10, 11, 12 and 14. For wider cumulative budgets append **both**
high words: the thirteenth word adds its value times 2³² to logical
memory bytes, the fourteenth does the same for temporary bytes. Send
the 12-word form when both high words are zero for compatibility with
older engines. Omitted step limits default to 1,000,000 each and temporary
bytes default to 67,108,864. Both depth limits have a maximum
of 128. Each encoded message is limited to 1 MiB.

`args` concatenates the tokens of each argument in order. A successful call
returns the tokens of one value. Tokens are JSON strings:

| Token | Meaning |
| --- | --- |
| `n`, `t`, `f` | Unit, true, false |
| `i42`, `d3.0` | Signed 64-bit integer, finite float |
| `shello`, `:active` | Text after the `s`, keyword including `:` |
| `v2` | Vector followed by two values |
| `r1` | Record followed by one keyword field name and its value |

For example, `["r1",":items","v2","i1","i2"]` represents `{:items [1 2]}`.
Counts are decimal. Data nesting is limited to 128. Calls have no external
service grants. The [Python binding](forma.py) implements this encoding.

## Status codes

| Status | Meaning |
| --- | --- |
| `FORMA_V1_OK` | Read the result, which may have zero length. |
| `FORMA_V1_DIAGNOSTIC` | Read the UTF-8 diagnostic. Failed loads preserve the previous state. |
| `FORMA_V1_INVALID` | Null argument or empty request. |
| `FORMA_V1_STOPPED` | Worker stopped unexpectedly. Close the handle. |
| `FORMA_V1_TOO_LARGE` | Request or diagnostic exceeded buffer capacity. |
| `FORMA_V1_EXHAUSTED` | Engine heap exhausted. Prior loads restored; retry a smaller operation. |
| `FORMA_V1_HISTORY_FULL` | Recovery record could not be retained. Prior loads restored. |
## Measuring isolated worker mappings

After `node scripts/build-native.mjs`, run `python3 bench/allocations.py`.
It links a temporary worker with `FORMA_PROFILE_MAPPINGS` and reads an
extended private header. Production worker messages stay unchanged.
For each operation the CSV gives the count of new mappings, cumulative
mapped and released bytes, peak live bytes, and end-of-request live
bytes and change. Each row must balance against its predecessor, including
requests omitted from the printed sample.

On macOS with 16 KiB pages, replaying the same 32 fork definitions in
temporary probes versus retaining them with loads gave these live bytes:

| Source | Temporary, 8 | Temporary, 32 | Retained, 8 | Retained, 32 |
| --- | ---: | ---: | ---: | ---: |
| Append to a 512-element vector | 5,029,888 | 5,029,888 | 6,438,912 | 9,551,872 |
| Replace a field in an eight-field record | 7,307,264 | 7,307,264 | 11,173,888 | 20,070,400 |

Reading the original and two retained record versions together peaked
at 39,747,584 bytes. The wider `PROFILE_RECORD_WIDTH=48` experiment
exhausted the 128 MiB worker limit (exit 75). On a separate 60-edit
file, checkpoint 30 released a net 1,245,184 bytes and checkpoint 60
released 1,277,952. Each following call mapped and released one page.

These figures include the worker buffers, cached storage, syntax,
checking and definition environments. They measure page-rounded engine
mappings. RSS, host history, stack use and individual collection object
sizes require separate instrumentation.
