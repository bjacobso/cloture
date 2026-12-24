export type Light = { readonly _tag: "On" } | { readonly _tag: "Off" };
export const result = ((item: Light) => {
  switch (item._tag) {
    case "On": {
      return 1n;
    }
    case "Off": {
      return 0n;
    }
  }
})(((): Light => ({ _tag: "Off" }))());
