(import "./preludes/lending.lisp" [loan-rule decide-loan])
(loan-rule Books 5 21)
(type Account {:today Int :borrowed Int :overdue Bool})
(signature init (-> Account))
(define init [] {:today 100 :borrowed 4 :overdue false})
(signature update (-> Account Event Account))
(define update [m event]
  (if (= event.target "borrowed") (assoc m :borrowed (+ m.borrowed 1))
    (assoc m :overdue (not m.overdue))))
(signature view (-> Account View))
(define view [m]
  (let [result (decide-loan Books m)]
    [(heading "decision" result.reason)
     (toggle "borrowed" (str "Borrowed: " m.borrowed) false)
     (toggle "overdue" "Overdue" m.overdue)]))
