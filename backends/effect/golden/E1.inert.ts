import { Context, Effect } from "effect";
export class Clock extends Context.Service<
  Clock,
  { readonly now: () => Effect.Effect<bigint, never, never> }
>()("Clock") {}
export const result = Effect.gen(function* () {
  const service = yield* Clock;
  return yield* service["now"]();
});
