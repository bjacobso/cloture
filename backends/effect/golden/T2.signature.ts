function int(n: bigint) {
  if (BigInt.asIntN(64, n) !== n) throw RangeError("integer overflow");
  return n;
}
const v8: (a0: bigint) => bigint = (v27: bigint): bigint => int(v27 + 1n);
export const result = v8(4n);
