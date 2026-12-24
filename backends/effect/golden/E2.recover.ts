import { Effect, Schema } from "effect";
export class Oops extends Schema.TaggedError<Oops>()("Oops", { value: Schema.BigInt }) {}
export const result = Effect.runSync(
  Effect.catchTag(
    Effect.fail(new Oops({ value: 1n })),
    "Oops",
    (v33: Oops): Effect.Effect<bigint, never, never> => Effect.succeed(7n),
  ),
);
