import { Context, Effect, Schema } from "effect";
export class Missing extends Schema.TaggedError<Missing>()("Missing", { value: Schema.BigInt }) {}
export class Store extends Context.Service<
  Store,
  {
    readonly read: (a0: bigint) => Effect.Effect<bigint, Missing, never>;
    readonly write: (a0: bigint) => Effect.Effect<bigint, never, never>;
  }
>()("Store") {}
function int(n: bigint) {
  if (BigInt.asIntN(64, n) !== n) throw RangeError("integer overflow");
  return n;
}
const v28: (a0: bigint, a1: boolean) => Effect.Effect<bigint, Missing, Store> = (
  v194: bigint,
  v195: boolean,
): Effect.Effect<bigint, Missing, Store> =>
  Effect.gen(function* () {
    const value = yield* Effect.succeed(null);
    return yield* ((v197: null): Effect.Effect<bigint, Missing, Store> =>
      Effect.gen(function* () {
        const value = yield* Effect.gen(function* () {
          const value = yield* Effect.gen(function* () {
            const service = yield* Store;
            return yield* service["read"](v194);
          });
          return yield* ((v201: bigint): Effect.Effect<bigint, never, never> =>
            Effect.succeed(v201))(value);
        });
        return yield* ((v207: bigint): Effect.Effect<bigint, never, Store> =>
          v195
            ? Effect.gen(function* () {
                const value = yield* Effect.gen(function* () {
                  const service = yield* Store;
                  return yield* service["write"](int(v207 + 2n));
                });
                return yield* ((v213: bigint): Effect.Effect<bigint, never, never> =>
                  Effect.succeed(v213))(value);
              })
            : Effect.succeed(v207))(value);
      }))(value);
  });
const v57: (a0: bigint) => Effect.Effect<bigint, Missing, never> = (
  v229: bigint,
): Effect.Effect<bigint, Missing, never> =>
  Object.is(v229, 0n) ? Effect.fail(new Missing({ value: v229 })) : Effect.succeed(int(v229 * 10n));
const v79: (a0: bigint, a1: boolean) => bigint = (v243: bigint, v244: boolean): bigint =>
  Effect.runSync(
    Effect.catchTag(
      Effect.provideService(
        v28(v243, v244),
        Store,
        Store.of({
          read: v57,
          write: (v246: bigint): Effect.Effect<bigint, never, never> => Effect.succeed(v246),
        }),
      ),
      "Missing",
      (v251: Missing): Effect.Effect<bigint, never, never> => Effect.succeed(-1n),
    ),
  );
export const result = [v79(4n, true), v79(4n, false), v79(0n, true)];
