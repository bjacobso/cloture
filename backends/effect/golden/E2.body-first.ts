import { Effect, Exit, Schema } from "effect";
export class Oops extends Schema.TaggedError<Oops>()("Oops", { value: Schema.BigInt }) {}
export const result = Effect.runSync(
  Effect.catchTag(
    Effect.uninterruptibleMask((restore) =>
      Effect.gen(function* () {
        const resource = yield* Effect.succeed(1n);
        const body = yield* Effect.exit(
          restore(
            ((v59: bigint): Effect.Effect<bigint, Oops, never> =>
              Effect.fail(new Oops({ value: 1n })))(resource),
          ),
        );
        const release = yield* Effect.exit(
          ((v62: bigint): Effect.Effect<null, Oops, never> => Effect.fail(new Oops({ value: 2n })))(
            resource,
          ),
        );
        if (Exit.isFailure(body)) return yield* Effect.failCause(body.cause);
        if (Exit.isFailure(release)) return yield* Effect.failCause(release.cause);
        return body.value;
      }),
    ),
    "Oops",
    (v66: Oops): Effect.Effect<bigint, never, never> =>
      ((item: Oops) => {
        switch (item._tag) {
          case "Oops": {
            const v69 = item.value;
            return Effect.succeed(v69);
          }
        }
      })(v66),
  ),
);
