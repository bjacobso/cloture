(import "../../preludes/org.lisp" [Org])
(import "../../preludes/expenses.lisp" [Category])
(import "../../preludes/dict.lisp" [dict-get dict-put])
(import "../../preludes/set.lisp" [set-has?])
(import "../../preludes/money.lisp" [sum-cents])
(export Expense Totals Decision decide)

(type Expense {:person String :category String :day Int :cents Int :receipt String})
; Totals cover one claimant and one month.
(type Totals (Vector {:key String :value Int}))
(type Decision {:decision String :reasons (Vector String) :approver String :totals Totals})

(define named [people id] (filter (fn [p] (= p.id id)) people))
(define reviewer [people id role seen]
  (if (if (= id "") true (set-has? seen id)) ""
    (let [matches (named people id)]
      (if (not (= (count matches) 1)) ""
        (let [p (first matches)]
          (if (= p.role role) id
            (reviewer people p.manager role (conj seen id))))))))

(define reason [xs applies code] (if applies (conj xs code) xs))
(define result [status reasons approver totals]
  {:decision status :reasons reasons :approver approver :totals totals})

(signature decide (-> (Vector Category) Org Expense Totals Int Decision))
(define decide [categories org line totals today]
  (let [people (named org.people line.person)
        person (= (count people) 1)
        rules (filter (fn [r] (= r.name line.category)) categories)
        known (= (count rules) 1)
        rule (if known (first rules) {:name "" :limit 0 :receipt 0 :cap 0 :approval ""})
        sum (sum-cents [(dict-get totals line.category 0) line.cents])
        over (if known (if sum.ok (> sum.value rule.cap) true) false)
        required (if known (>= line.cents rule.receipt) false)
        absent (if required (= line.receipt "no") false)
        unknown (if required (if absent false (not (= line.receipt "yes"))) false)
        a (reason [] (not person) "unknown-person")
        b (reason a (not known) "unknown-category")
        c (reason b (<= line.cents 0) "nonpositive")
        d (reason c (> line.day today) "future-day")
        e (reason d (if known (> line.cents rule.limit) false) "line-limit")
        f (reason e absent "receipt-required")
        g (reason f unknown "receipt-unknown")
        reasons (reason g over "monthly-cap")]
    (if (if over true (> (count f) 0)) (result "rejected" reasons "" totals)
      (if unknown (result "missing" reasons "" totals)
        (if (= rule.approval "auto")
          (result "approved" [] "" (dict-put totals line.category sum.value))
          (let [p (first people)
                next (reviewer org.people p.manager rule.approval [line.person])]
            (if (= next "") (result "missing" ["no-approver"] "" totals)
              (result "review" [] next totals))))))))
