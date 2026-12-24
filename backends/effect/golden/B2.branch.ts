function int(n: bigint) {
  if (BigInt.asIntN(64, n) !== n) throw RangeError("integer overflow");
  return n;
}
export const result = true ? 42n : int(1n / 0n);
