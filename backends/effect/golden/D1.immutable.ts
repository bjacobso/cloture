import { Schema } from "effect";
export const Row0 = Schema.Struct({ n: Schema.BigInt });
export type Row0 = typeof Row0.Type;
export const result = (() => {
  const v20 = Row0.make({ n: 1n });
  const v21 = { ...v20, n: 2n };
  return [v20["n"], v21["n"]];
})();
