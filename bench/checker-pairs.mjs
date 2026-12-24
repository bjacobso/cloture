// Each original comes from the pinned v1 tree. Pair it with a nearby
// executable program to verify the behavior on the other side of the boundary.
const duplicate = (line) => ({
  reference: "typecheck/pattern-redundancy",
  diagnostic: `${line}:3: duplicate case Some`,
  edit: ["  (Some y) y\n", ""], type: "Int", value: "42",
  policy: "strict-match",
});
const incomplete = (line, column) => ({
  reference: "typecheck/pattern-exhaustiveness",
  diagnostic: `${line}:${column}: missing case None`,
  edit: ["(Some x) x)", "(Some x) x None 0)"], type: "Int", value: "42",
});
export const pairs = {
  "match-define-alias-chain-duplicate-constructor-warning": duplicate(6),
  "match-define-bound-duplicate-constructor-warning": duplicate(5),
  "match-duplicate-constructor-warning": duplicate(4),
  "match-let-alias-chain-non-exhaustive-warning": incomplete(4, 4),
  "match-let-bound-non-exhaustive-warning": incomplete(3, 4),
  "match-non-exhaustive-warning": incomplete(2, 2),
  "match-redundant-after-wildcard-warning": {
    reference: "typecheck/pattern-redundancy",
    diagnostic: "4:3: unreachable case after wildcard",
    edit: ["  _ 0\n  (Some x) x\n  (None) 0", "  (Some x) x\n  _ 0"],
    type: "Int", value: "42", policy: "strict-match",
  },
  "contextual-option-required-field-error": {
    reference: "typecheck/type-mismatch",
    diagnostic: "3:9: expected {:name String :vendor (Optional String)}, got {}; missing field :name",
    edit: ["(valid? {})", '(valid? {:name "Ada"})'], type: "Bool", value: "true",
  },
  "function-type-arity-error": {
    reference: "typecheck/type-expression-shape",
    diagnostic: "1:4: expected (-> Float), got Int",
    edit: ["(: 1 (-> Float))", "((: (fn [] 1.5) (-> Float)))"],
    type: "Float", value: "1.5", policy: "nullary-arrow",
  },
  "nested-function-success": {
    reference: "Int -> Int -> Int", signature: "(-> Int (-> Int Int))",
    edit: ["(fn [x] (fn [y] (+ x y)))", "(((fn [x] (fn [y] (+ x y))) 2) 3)"],
    type: "Int", value: "5", policy: "explicit-grouping",
  },
};
