const v1: bigint = 42n;
const v5: () => bigint = (): bigint => v1;
export const result = (() => {
  const v31 = 0n;
  return v5();
})();
