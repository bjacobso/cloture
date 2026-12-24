import { Schema } from "effect";
export const Row0 = Schema.Struct({ n: Schema.BigInt });
export type Row0 = typeof Row0.Type;
export const result = Row0.make({ n: 7n });
