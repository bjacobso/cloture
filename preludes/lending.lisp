(export loan-rule LoanRule decide-loan)

(type LoanRule {:collection Symbol :limit Int :days Int})
(form (loan-rule collection limit days)
  :types {:collection Symbol :limit Int :days Int}
  :ir LoanRule
  {:collection collection :limit limit :days days})

; Dates are whole days supplied by the circulation desk.
(signature decide-loan (-> LoanRule {:today Int :borrowed Int :overdue Bool}
                                   {:reason String :due Int}))
(define decide-loan [rule account]
  (if account.overdue {:reason "overdue" :due 0}
    (if (>= account.borrowed rule.limit) {:reason "limit" :due 0}
      {:reason "approved" :due (+ account.today rule.days)})))
