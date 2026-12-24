import { Effect } from "effect";
function int(n: bigint) {
  if (BigInt.asIntN(64, n) !== n) throw RangeError("integer overflow");
  return n;
}
export const result = Effect.runSync(
  Effect.gen(function* () {
    const value = yield* Effect.succeed(null);
    return yield* ((v40: null): Effect.Effect<bigint, never, never> =>
      Effect.gen(function* () {
        const value = yield* Effect.gen(function* () {
          const value = yield* Effect.succeed(40n);
          return yield* ((v42: bigint): Effect.Effect<bigint, never, never> => Effect.succeed(v42))(
            value,
          );
        });
        return yield* ((v48: bigint): Effect.Effect<bigint, never, never> =>
          Effect.succeed(int(2n + v48)))(value);
      }))(value);
  }),
);
