import { Schema } from "effect";
export const Row0 = Schema.Struct({ z: Schema.BigInt, a: Schema.Boolean });
export type Row0 = typeof Row0.Type;
export const result = Row0.make({ z: 1n, a: false });
