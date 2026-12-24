(define-for-syntax compile-rule [clause]
  (let [parts (syntax-children clause)]
    (if (= (count parts) 3)
      (let [op (syntax-token (first parts))
            field (nth parts 1)
            limit (nth parts 2)]
        (if (= op "minimum") `(>= ~field ~limit)
          (if (= op "maximum") `(<= ~field ~limit)
            (syntax-error (first parts) "expected minimum or maximum"))))
      (syntax-error clause "expected a comparison, field and limit"))))

(define-for-syntax compile-rules [clauses]
  (if (= (syntax-kind clauses) "vector")
    `[~@(map compile-rule (syntax-children clauses))]
    (syntax-error clauses "expected a vector of rules")))

(macro (checks clauses) `~(compute (compile-rules (syntax clauses))))
(define eligible [age score]
  (checks [(minimum age 18) (maximum score 5)]))
(eligible 21 7)
