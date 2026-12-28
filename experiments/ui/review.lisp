(import "./examples/expenses/import.lisp" [import-batch])
(import "./examples/expenses/decide.lisp" [Expense])
(type Review {:expense Expense :decision String :reasons (Vector String) :approver String :note String})
(type Model {:queue (Vector Review) :selected Int :query String :category String :status String :errors Int})
(signature init (-> Model))
(define init [] {:queue [] :selected -1 :query "" :category "" :status "" :errors 0})
(signature update (-> Model Event Model))
(define update [m event]
  (if (= event.target "import")
    (let [batch (import-batch event.value)
          queue (map (fn [e] {:expense e :decision "pending" :reasons [] :approver "" :note ""}) batch.records)]
      (assoc (assoc (init) :queue queue) :errors (count batch.errors)))
    (assoc m :query event.value)))
(signature view (-> Model View))
(define view [m]
  [(heading "total" (str "Expenses: " (count m.queue)))
   (field "search" "Search" m.query)])
