export type Pair =
  | { readonly _tag: "Both"; readonly p0: bigint; readonly p1: bigint }
  | { readonly _tag: "Empty" };
function int(n: bigint) {
  if (BigInt.asIntN(64, n) !== n) throw RangeError("integer overflow");
  return n;
}
export const result = ((item: Pair) => {
  switch (item._tag) {
    case "Empty": {
      return int(1n / 0n);
    }
    case "Both": {
      const v32 = item.p0;
      const v33 = item.p1;
      return int(v32 - v33);
    }
  }
})(((): Pair => ({ _tag: "Both", p0: 9n, p1: 4n }))());
