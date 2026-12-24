import { Option, Schema } from "effect";
export const Row0 = Schema.Struct({ n: Schema.Option(Schema.BigInt) });
export type Row0 = typeof Row0.Type;
export const result = (() => {
  const v27 = Row0.make({ n: Option.none() });
  return ((item: Option.Option<bigint>) => {
    switch (item._tag) {
      case "Some": {
        const v33 = item.value;
        return v33;
      }
      case "None": {
        return 9n;
      }
    }
  })(v27["n"]);
})();
