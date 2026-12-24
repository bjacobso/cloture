import { Schema } from "effect";
export const Row0 = Schema.Struct({ items: Schema.Array(Schema.BigInt) });
export type Row0 = typeof Row0.Type;
export const result = (() => {
  const v34 = Row0.make({ items: [1n] });
  const v35 = { ...v34, items: [...v34["items"], 2n] };
  const v43 = { ...v34, items: [...v34["items"], 3n] };
  return [v34["items"], v35["items"], v43["items"]];
})();
