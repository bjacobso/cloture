# Tests written in Forma

## Capturing an expectation's location

L5 could already highlight an argument with `syntax-error`, but doing so
ends expansion. A failed expectation has to return its location as data
and let the next test run. `syntax-kind`, `syntax-token` and
`syntax-children` cannot distinguish two identical calls on different
lines. The new active template escape `~(syntax-site)` inserts the
invocation's existing location as a string literal. It uses the same
allocation and origin handling as computed literals. No new runtime
primitive, inference rule or backend operation is required.

The host supplies the source name. Compiling the same suite under two
different paths can therefore change the path prefix. The portable L5
fixtures compare sites within a source; the Blood regression checks an
exact path, line and column across two submissions.

```sh
node scripts/gate.mjs
node bench/independent.mjs
```
