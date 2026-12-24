(import "../../preludes/org.lisp" [organization person])
(import "../../preludes/expenses.lisp" [expense-policy category])
(export policy)

(define policy
  (expense-policy
    (organization ["staff" "manager" "director"]
      [(person "ada" "staff" "bea")
       (person "bea" "manager" "cy")
       (person "cy" "director" "")])
    ; Category, line limit, receipt threshold, monthly cap, approval.
    [(category "meals" 5000 2500 20000 "auto")
     (category "travel" 50000 10000 150000 "director")]))
policy
