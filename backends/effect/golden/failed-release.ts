import { Effect, Exit, Schema } from "effect";
export class Oops extends Schema.TaggedError<Oops>()("Oops", { value: Schema.BigInt }) {}
export const result = Effect.uninterruptibleMask((restore) =>
  Effect.gen(function* () {
    const resource = yield* Effect.succeed(1n);
    const body = yield* Effect.exit(
      restore(
        ((v35: bigint): Effect.Effect<bigint, never, never> => Effect.succeed(v35))(resource),
      ),
    );
    const release = yield* Effect.exit(
      ((v40: bigint): Effect.Effect<null, Oops, never> => Effect.fail(new Oops({ value: 2n })))(
        resource,
      ),
    );
    if (Exit.isFailure(body)) return yield* Effect.failCause(body.cause);
    if (Exit.isFailure(release)) return yield* Effect.failCause(release.cause);
    return body.value;
  }),
);
