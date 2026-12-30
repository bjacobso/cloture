// Exercise the actual emitted representation in a disposable Blood package.
// Output parity alone would also pass with full copies on every update.
import {execFileSync} from "../scripts/child.mjs";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";

const root=mkdtempSync(join(tmpdir(),"forma-aot-sharing-"));
const pkg=join(root,"compiled");
const blood=process.env.BLOOD?resolve(process.env.BLOOD):"blood";
try {
  execFileSync(blood,["new",pkg,"--name","compiled"]);
  const source=execFileSync("./forma",["emit-blood","examples/aot-records.lisp"],{encoding:"utf8"});
  writeFileSync(join(pkg,"main.blood"),source+`
priv fn test_budget() -> Budget {
    Budget { limits: Limits { steps: 1000000, memory_bytes: 67108864, temporary_bytes: 67108864,
                              output_bytes: 1048576, depth: 128, requests: 0 } }
}

test "compiled vector forks share prefixes and use indexed reads" {
    let budget = test_budget()
    let cancel = Atomic.new<bool>(false)
    let base = retain(mut budget, "test", vector([num(0)]))?
    let xs = base.clone()
    for i in 1..1026 {
        xs = extend(mut budget, cancel, "test", "conj", xs, num(i.to_i64()))?
    }
    let fork = extend(mut budget, cancel, "test", "conj", base, num(99))?
    assert budget.versions.len() == 1027
    assert fork is .Snapshot(f) && budget.versions[f.head].parent == 0
    assert xs is .Snapshot(s) && s.size == 1026
    for i in 0..1026 {
        assert index_item(mut budget, "test", xs, i.to_i64())? is .Int(n) && n == i.to_i64()
    }
    assert index_item(mut budget, "test", fork, 1)? is .Int(v) && v == 99
    assert size(base, "test")? is .Int(count) && count == 1
}

test "compiled record edits share their root across compaction" {
    let budget = test_budget()
    let base = retain(mut budget, "test", record(Map.new()))?
    let left = update(mut budget, "test", base, keyword(":x"), num(1))?
    let right = update(mut budget, "test", base, keyword(":x"), num(2))?
    assert budget.versions.len() == 3
    assert left is .Snapshot(a) && right is .Snapshot(b) &&
        budget.versions[a.head].parent == budget.versions[b.head].parent
    let current = left.clone()
    for i in 0..70 { current = update(mut budget, "test", current, keyword(":x"), num(i.to_i64()))? }
    assert access(mut budget, "test", current, keyword(":x"))? is .Int(x) && x == 69
    assert access(mut budget, "test", left, keyword(":x"))? is .Int(y) && y == 1
    assert access(mut budget, "test", right, keyword(":x"))? is .Int(z) && z == 2
}
`);
  execFileSync(blood,["test"],{cwd:pkg,stdio:["ignore","inherit","inherit"]});
} finally { rmSync(root,{recursive:true,force:true}); }
