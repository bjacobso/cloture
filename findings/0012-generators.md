# How strong are the generators?

Together the seven suites caught **13 of 20** planted faults at seed 1
and 100 draws per suite. Revision caught 12 on its own. Five faults
tripped every suite through shared integer expressions. Of 10,000 tagged
programs only 7,554 were distinct: the nullary branch of the base choice
template discards an entire generated operand. [Distributions and rule
coverage](generator-reach.md) show what each suite can exercise.

**Question and hypothesis.** Does agreement on thousands of generated
programs imply breadth? I expected common arithmetic faults to dominate
and changes to declarations or unused values to escape.

**Method.** `node bench/faults.mjs` builds an unchanged control and then
one private native library per single-line edit. The Wasm and Python
implementations stay unchanged. Each column runs the real suite with
`--count 100`: F fuzz, S soundness (triples), R revisions (six snapshots),
T tagged, C classes, M templates, A actions. X means a failed comparison
or unexpected language rejection. Build failures and timeouts abort.

| Fault | F | S | R | T | C | M | A |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 1 Decode LF escape as tab | | | | | | | |
| 2 Decode tab as space | | | | | | | |
| 3 Start comment with `#` | X | X | X | | | | |
| 4 Advance two lines per LF | | | X | | | | |
| 5 Unquote instead of splice | | | | | | X | |
| 6 Infer Int result for `not` | | | | | | | |
| 7 Infer Bool result for `count` | | | | | | | |
| 8 Require Bool index | X | X | X | X | X | X | X |
| 9 Unify vector element with itself | X | X | X | | X | | |
| 10 Require Int condition | X | X | X | X | X | X | X |
| 11 Accept equality in `<` | X | X | X | X | X | X | X |
| 12 Add instead of subtract | X | X | X | X | X | X | X |
| 13 Swap conditional branches | X | X | X | X | X | X | X |
| 14 Return input of `not` | | | | | | | |
| 15 Reverse in forward order | | | | | | | |
| 16 Invert body change test | | | X | | | | |
| 17 Ignore signature changes | | | | | | | |
| 18 Skip invalidation on removal | | | X | | | | |
| 19 Queue callers without marking dirty | | | X | | | | |
| 20 Report path as removed name | | | X | | | | |
| Caught / 20 | 7 | 7 | 12 | 5 | 6 | 6 | 5 |

**Result.** The escaped LF occurs in an unread binding. The other
survivors depend on operations or edit shapes absent from these
generators. [Direct fixtures](../bench/fault-fixtures.py) observe decoded
values, primitive types and results, and rejection after changing only
a signature. Each of the seven survivors failed exactly one fixture
in a second run. The control passed. Fault 3 also exposed
an uninitialized probe after a rejected initial revision; the native
driver now asserts that the initial program loads before probing.

**Threats to validity.** Hand-selected faults, one seed and a short
prefix favor frequent forms. Revisions alone exercise revision machinery
and compare reports as well as values. A common bug in both Blood targets
can be harder to find. Distinct sources can differ only in constants.

**Related work and reproduction.** The [checked failure experiment](0008-checked-failures.md)
mutates inputs; this audit mutates the implementation. Run `node
scripts/gate.mjs --full`, `node bench/reach.mjs`, then `node
bench/faults.mjs` from this revision. The last command prints a private
`build/faults-*` directory with `matrix.txt` and individual logs.
