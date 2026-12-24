import { Effect, Exit, Schema } from "effect";
export class Oops extends Schema.TaggedError<Oops>()("Oops", { value: Schema.BigInt }) {}
export const result = Effect.runSync(
  Effect.catchTag(
    Effect.uninterruptibleMask((restore) =>
      Effect.gen(function* () {
        const resource = yield* Effect.succeed(1n);
        const body = yield* Effect.exit(
          restore(
            ((v77: bigint): Effect.Effect<bigint, Oops, never> =>
              Effect.uninterruptibleMask((restore) =>
                Effect.gen(function* () {
                  const resource = yield* Effect.succeed(2n);
                  const body = yield* Effect.exit(
                    restore(
                      ((v79: bigint): Effect.Effect<bigint, never, never> => Effect.succeed(0n))(
                        resource,
                      ),
                    ),
                  );
                  const release = yield* Effect.exit(
                    ((v82: bigint): Effect.Effect<null, Oops, never> =>
                      Effect.fail(new Oops({ value: 1n })))(resource),
                  );
                  if (Exit.isFailure(body)) return yield* Effect.failCause(body.cause);
                  if (Exit.isFailure(release)) return yield* Effect.failCause(release.cause);
                  return body.value;
                }),
              ))(resource),
          ),
        );
        const release = yield* Effect.exit(
          ((v87: bigint): Effect.Effect<null, Oops, never> => Effect.fail(new Oops({ value: 2n })))(
            resource,
          ),
        );
        if (Exit.isFailure(body)) return yield* Effect.failCause(body.cause);
        if (Exit.isFailure(release)) return yield* Effect.failCause(release.cause);
        return body.value;
      }),
    ),
    "Oops",
    (v91: Oops): Effect.Effect<bigint, never, never> =>
      ((item: Oops) => {
        switch (item._tag) {
          case "Oops": {
            const v94 = item.value;
            return Effect.succeed(v94);
          }
        }
      })(v91),
  ),
);
