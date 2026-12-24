import { Context, Effect } from "effect";
export class Store extends Context.Service<
  Store,
  { readonly read: (a0: bigint) => Effect.Effect<bigint, never, never> }
>()("Store") {}
function int(n: bigint) {
  if (BigInt.asIntN(64, n) !== n) throw RangeError("integer overflow");
  return n;
}
export const result = Effect.runSync(
  Effect.provideService(
    Effect.gen(function* () {
      const service = yield* Store;
      return yield* service["read"](40n);
    }),
    Store,
    Store.of({ read: (a0) => Effect.sync(() => ((v38: bigint): bigint => int(v38 + 2n))(a0)) }),
  ),
);
