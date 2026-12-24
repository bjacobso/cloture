function int(n: bigint) {
  if (BigInt.asIntN(64, n) !== n) throw RangeError("integer overflow");
  return n;
}
export const result = (() => {
  const v26 = 40n;
  const v27 = (v28: bigint): bigint => int(v28 + v26);
  const v34 = 10n;
  return v27(2n);
})();
