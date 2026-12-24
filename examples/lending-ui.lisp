(import "../preludes/lending.lisp" [loan-rule decide-loan])
(loan-rule Books 5 21)
(type Model {:today Int :borrowed Int :overdue Bool})
(signature init (-> Model))
(define init [] {:today 100 :borrowed 4 :overdue false})
(signature view (-> Model View))
(define view [m]
  (let [loan (decide-loan Books m)]
    [(heading "decision" loan.reason) (toggle "late" "Overdue" m.overdue)]))
(signature update (-> Model Event Model))
(define update [m event] (if (= event.target "late") (assoc m :overdue (not m.overdue)) m))
