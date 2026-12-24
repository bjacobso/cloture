function int(n: bigint) {
  if (BigInt.asIntN(64, n) !== n) throw RangeError("integer overflow");
  return n;
}
export const result = int(2n + 3n);
