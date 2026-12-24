(import "../../preludes/org.lisp" [organization person])
(import "../../preludes/expenses.lisp" [expense-policy category])
(export policy)

(define policy
  (expense-policy
    (organization ["staff" "manager" "director"]
      [(person "ana" "staff" "sam")
       (person "sam" "manager" "lee")
       (person "lee" "director" "")])
    ; Category, line limit, receipt threshold, monthly cap, approval.
    [(category "meal" 5000 2000 10000 "auto")
     (category "travel" 50000 2000 100000 "director")]))
policy
