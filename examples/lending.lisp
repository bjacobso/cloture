(import "../preludes/lending.lisp" [loan-rule decide-loan])
(import "../preludes/journeys.lisp" [journey run-journeys])

(loan-rule Books 5 21)
(loan-rule Equipment 1 3)
(define request [r] (decide-loan r.rule r.account))
(define cases
  [(journey "last book slot"
     {:rule Books :account {:today 100 :borrowed 4 :overdue false}}
     {:reason "approved" :due 121})
   (journey "equipment limit"
     {:rule Equipment :account {:today 100 :borrowed 1 :overdue false}}
     {:reason "limit" :due 0})
   (journey "overdue takes precedence"
     {:rule Books :account {:today 100 :borrowed 5 :overdue true}}
     {:reason "overdue" :due 0})])
{:rules [Books Equipment] :report (run-journeys request cases)}
