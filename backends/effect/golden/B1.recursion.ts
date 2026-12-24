function int(n: bigint) {
  if (BigInt.asIntN(64, n) !== n) throw RangeError("integer overflow");
  return n;
}
const v1: (a0: bigint) => boolean = (v50: bigint): boolean =>
  Object.is(v50, 0n) ? true : v19(int(v50 - 1n));
const v19: (a0: bigint) => boolean = (v61: bigint): boolean =>
  Object.is(v61, 0n) ? false : v1(int(v61 - 1n));
export const result = v1(4n);
