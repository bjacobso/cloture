import { Effect, Exit } from "effect";
function int(n: bigint) {
  if (BigInt.asIntN(64, n) !== n) throw RangeError("integer overflow");
  return n;
}
export const result = Effect.runSync(
  Effect.uninterruptibleMask((restore) =>
    Effect.gen(function* () {
      const resource = yield* Effect.succeed(41n);
      const body = yield* Effect.exit(
        restore(
          ((v28: bigint): Effect.Effect<bigint, never, never> => Effect.succeed(int(v28 + 1n)))(
            resource,
          ),
        ),
      );
      const release = yield* Effect.exit(
        ((v34: bigint): Effect.Effect<null, never, never> => Effect.succeed(null))(resource),
      );
      if (Exit.isFailure(body)) return yield* Effect.failCause(body.cause);
      if (Exit.isFailure(release)) return yield* Effect.failCause(release.cause);
      return body.value;
    }),
  ),
);
