import { Option, Schema } from "effect";
export const Row0 = Schema.Struct({ n: Schema.Option(Schema.BigInt) });
export type Row0 = typeof Row0.Type;
export const result = Row0.make({ n: Option.some(7n) });
