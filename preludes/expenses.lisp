(export Category category expense-policy)
(type Category {:name String :limit Int :receipt Int :cap Int :approval String})

(macro (category name limit receipt cap approval)
  :types {:name String :limit Int :receipt Int :cap Int :approval String}
  :ir Category
  {:name name :limit limit :receipt receipt :cap cap :approval approval})

; Inspect intact declarations before typed macros check their arguments.
(define-for-syntax policy-member [tokens token]
  (reduce (fn [found item] (if found true (= item token))) false tokens))

(define-for-syntax check-categories [roles rows i seen]
  (if (= i (count rows)) true
    (let [row (nth rows i) args (syntax-children row)]
      (if (not (= (count args) 6)) (syntax-error row "expected a category with five arguments")
        (let [name (nth args 1) key (syntax-token name)
              role (nth args 5) approval (syntax-token role)]
          (if (policy-member seen key) (syntax-error name "duplicate category")
            (if (if (= approval "\"auto\"") true (policy-member roles approval))
              (check-categories roles rows (+ i 1) (conj seen key))
              (syntax-error role "unknown approval role"))))))))

(define-for-syntax policy-rows [org categories]
  (let [parts (syntax-children org)]
    (if (not (= (count parts) 3)) (syntax-error org "expected an organization")
      (if (not (= (syntax-kind categories) "vector")) (syntax-error categories "expected a category vector")
      (let [roles (map (fn [r] (syntax-token r)) (syntax-children (nth parts 1)))]
        (if (check-categories roles (syntax-children categories) 0 [])
          categories (syntax-error categories "invalid categories")))))))

(macro (expense-policy org categories)
  `{:org ~org :categories ~(compute (policy-rows (syntax org) (syntax categories)))})
