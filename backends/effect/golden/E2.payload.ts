import { Effect, Schema } from "effect";
export class Oops extends Schema.TaggedError<Oops>()("Oops", { value: Schema.BigInt }) {}
function int(n: bigint) {
  if (BigInt.asIntN(64, n) !== n) throw RangeError("integer overflow");
  return n;
}
export const result = Effect.runSync(
  Effect.catchTag(
    Effect.gen(function* () {
      const value = yield* Effect.succeed(null);
      return yield* ((v75: null): Effect.Effect<bigint, Oops, never> =>
        Effect.gen(function* () {
          const value = yield* Effect.gen(function* () {
            const value = yield* Effect.fail(new Oops({ value: 5n }));
            return yield* ((v77: bigint): Effect.Effect<bigint, never, never> =>
              Effect.succeed(v77))(value);
          });
          return yield* ((v83: bigint): Effect.Effect<bigint, never, never> =>
            Effect.succeed(int(1n + v83)))(value);
        }))(value);
    }),
    "Oops",
    (v92: Oops): Effect.Effect<bigint, never, never> =>
      ((item: Oops) => {
        switch (item._tag) {
          case "Oops": {
            const v95 = item.value;
            return Effect.succeed(int(v95 + 4n));
          }
        }
      })(v92),
  ),
);
