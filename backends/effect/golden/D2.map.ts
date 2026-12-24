function int(n: bigint) {
  if (BigInt.asIntN(64, n) !== n) throw RangeError("integer overflow");
  return n;
}
export const result = [3n, 2n, 1n].map((v19: bigint): bigint => int(v19 * v19));
