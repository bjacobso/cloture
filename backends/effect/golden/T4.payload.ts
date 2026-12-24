export type Maybe = { readonly _tag: "Yes"; readonly p0: bigint } | { readonly _tag: "No" };
const v10: (a0: Maybe) => bigint = (v41: Maybe): bigint =>
  ((item: Maybe) => {
    switch (item._tag) {
      case "Yes": {
        const v44 = item.p0;
        return v44;
      }
      default: {
        return 0n;
      }
    }
  })(v41);
export const result = [
  v10(((): Maybe => ({ _tag: "Yes", p0: 42n }))()),
  v10(((): Maybe => ({ _tag: "No" }))()),
];
