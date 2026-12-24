import { Effect, Schema } from "effect";
export class Oops extends Schema.TaggedError<Oops>()("Oops", { value: Schema.BigInt }) {}
export const result = Effect.fail(new Oops({ value: 7n }));
