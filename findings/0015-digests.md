# 0015 · SHA-256 for UTF-8 packages

**Result.** Keep `sha256 : (-> String String)` as one primitive. At
1 KiB the Forma-only attempt exhausted the default step allowance
before completing even the message schedule. The standard library
implementation returned the expected digest at all three sizes.

**Question and hypothesis.** Could the existing integer operations
and `text-chars` support packaging without extending the core?
The hypothesis was that scalar materialization would dominate for
large packages and arithmetic emulation of bit operations for small ones.

**Method.** `node bench/digest-cost.mjs` runs a fresh native CLI per
input. The [prefix probe](../bench/digest-prefix.lisp) packs complete
ASCII blocks into big-endian words and computes the SHA-256 message
schedule with integer division, multiplication and addition. It stops
before padding and compression. One 64-byte block completed in 12.7 ms.
The alternative hashes the original UTF-8 bytes with Blood's
`std.crypto.Sha256`, checking cancellation and charging a step per
4 KiB chunk. It reserves 64 output bytes. Effect output uses Node's
`createHash`; the independent Python implementation uses `hashlib`.

| ASCII input | Forma prefix: time to failure | Native primitive: time to digest |
| --- | --- | ---: |
| 1 KiB | 83.0 ms, step limit in schedule | 2.4 ms |
| 1 MiB | 37.9 ms, step limit in `text-chars` | 5.3 ms |
| 16 MiB | 41.6 ms, memory limit evaluating input to `text-chars` | 42.6 ms |

**Limitations.** These are single local wall-clock samples including
startup, reading, checking and evaluation. The prefix is an incomplete
implementation; failure times do not measure full hashing throughput.
Native bit operators could reduce schedule cost but would leave the
large-input scalar vector and its budget charges. No new bit operators
were added. `sha256` accepts text only. Generated TypeScript using
it requires `node:crypto`.

**2026-12-25 · Binary inputs.** UTF-8 cannot represent every byte
sequence. For example, scalar 255 encodes as `c3 bf`, while a binary
file can contain `ff` alone. The schedule cost above applies equally
to binary input. `sha256-bytes` accepts a vector of integers, checks
each octet before conversion and returns `None` on invalid input.
The interpreter and emitted Blood visit each integer under the step
budget. `node bench/digest-cost.mjs` compares lengths around the
padding and block boundaries against Node and exercises all octets.
Materializing vectors still limits the size of binary inputs.

**Related work and reproduction.** [FIPS 180-4](https://doi.org/10.6028/NIST.FIPS.180-4),
§6.2, specifies the schedule and digest. Run `node scripts/gate.mjs`,
`node bench/independent.mjs`, `node bench/digest-cost.mjs`,
`node bench/standalone.mjs` and `node bench/targets.mjs --programs-only`.
Portable fixtures cover empty input, `abc`, a two-block vector, one
million `a` characters, UTF-8 and two type errors.
