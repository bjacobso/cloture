# Can a Forma library own OpenAPI response grouping?

Yes. The [OpenAPI library](../preludes/openapi.lisp) now groups declared
failures by HTTP status and joins their descriptions. The JavaScript
generator decodes opaque payload schemas and serializes each group as a
single schema or `oneOf`. The example client and OpenAPI document were
byte-identical before and after the move.

**Hypothesis.** The [OpenAPI Responses Object](https://spec.openapis.org/oas/v3.1.0#responses-object)
allows one entry per status. A fold over checked failures can preserve
declaration order even when two matching statuses are separated. This
decision requires no I/O or compiler access.

**Method.** After the gate run `node bench/response-groups.mjs` and
`node bench/openapi.mjs --projection-only`. The first checks an empty
session before loading the library, then groups 404, 422, 404, 403, 404.
Native and checked Wasm return `E0 or E2 or E4` for the first group.
The session also checks every payload and the other descriptions.
The second compares the two manifest formats and checks shared 404
alternatives in the emitted document. For the historical comparison,
run `node scripts/generate-http.mjs examples/descriptor-app.json OUT`
with distinct fresh directories at `3e6ec86` and this revision, then
compare with `diff -r`.

**Cost and limits.** The [budget search](../bench/action-cost.mjs)
measured 540 steps, depth 14 and 198,632 logical bytes for the five
failures. Median checked Wasm time including the library was 6,000 µs
over 101 calls after ten warmups. The old JavaScript loop ran outside
Forma's budget. Scanning existing groups per failure can take quadratic
time; this example gives no bound for large manifests. The library grew
by 13 lines, the generator shrank by four, and Blood stayed unchanged.
Checked type projection in `emit-json` remains available without a prelude.
