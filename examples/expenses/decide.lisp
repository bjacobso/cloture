(import "../../preludes/org.lisp" [Org])
(import "../../preludes/expenses.lisp" [Category])
(import "../../preludes/dict.lisp" [dict-get dict-put])
(import "../../preludes/set.lisp" [set-has?])
(import "../../preludes/money.lisp" [sum-cents])
(export Expense Totals Decision decide)

(type Expense {:person String :category String :day Int :cents Int :receipt Bool :project String})
; One person's month, keyed by category.
(type Totals (Vector {:key String :value Int}))
(type Decision {:decision String :reasons (Vector String) :route (Vector String)
                :next String :totals Totals})

(define people-named [people id] (filter (fn [p] (= p.id id)) people))

; A broken chain must never result in automatic approval or self-review.
(define reviewers [people id role seen]
  (if (if (= id "") true (set-has? seen id)) []
    (let [matches (people-named people id)]
      (if (not (= (count matches) 1)) []
        (let [p (first matches)]
          (if (= p.role role) [id]
            (let [rest (reviewers people p.manager role (conj seen id))]
              (if (= (count rest) 0) [] (concat [id] rest)))))))))

(define reason [xs applies code] (if applies (conj xs code) xs))
(define outcome [status reasons route totals]
  {:decision status :reasons reasons :route route
   :next (if (= (count route) 0) "" (first route)) :totals totals})

(signature decide (-> (Vector Category) Org Expense Totals Int Decision))
(define decide [categories org line totals today]
  (let [people (people-named org.people line.person)
        rules (filter (fn [rule] (= rule.name line.category)) categories)
        known (= (count rules) 1)
        rule (if known (first rules) {:name "" :limit 0 :receipt 0 :cap 0 :approval ""})
        spent (dict-get totals line.category 0)
        sum (sum-cents [spent line.cents])
        over (if known (if sum.ok (> sum.value rule.cap) true) false)
        r1 (reason [] (not (= (count people) 1)) "unknown-person")
        r2 (reason r1 (not known) "unknown-category")
        r3 (reason r2 (<= line.cents 0) "nonpositive")
        r4 (reason r3 (> line.day today) "future-day")
        r5 (reason r4 (= line.project "closed") "closed-project")
        r6 (reason r5 (if known (> line.cents rule.limit) false) "line-limit")
        failed (reason r6 over "monthly-cap")
        missing (reason failed (= line.project "") "missing-project")
        receipt (if known (if line.receipt false (>= line.cents rule.receipt)) false)
        reasons (reason missing receipt "missing-receipt")]
    (if (> (count failed) 0) (outcome "rejected" reasons [] totals)
      (if (> (count reasons) 0) (outcome "incomplete" reasons [] totals)
        (if (= rule.approval "auto")
          (outcome "approved" [] [] (dict-put totals line.category sum.value))
          (let [p (first people)
                chain (reviewers org.people p.manager rule.approval [line.person])]
            (if (= (count chain) 0)
              (outcome "incomplete" ["missing-reviewer"] [] totals)
              (outcome "review" [] chain totals))))))))
