import { Effect } from "effect";
const v9: () => Effect.Effect<bigint, never, never> = (): Effect.Effect<bigint, never, never> =>
  Effect.succeed(5n);
export const result = Effect.runSync(v9());
