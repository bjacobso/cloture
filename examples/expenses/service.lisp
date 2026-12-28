(import "policy.lisp" [policy])
(import "decide.lisp" [Expense Totals Decision decide])
(import "import.lisp" [ImportResult import-batch])
(export submit ingest)

(type Request {:line Expense :totals Totals :today Int})
(service Store (: save (-> Request (Effect Unit))))

(signature submit (-> Request (Effect Decision [] [Store.save])))
(define submit [request]
  (do! [saved (Store.save request)]
    (succeed (decide (get policy :categories) (get policy :org)
                     request.line request.totals request.today))))

(signature ingest (-> String (Effect ImportResult)))
(define ingest [text] (succeed (import-batch text)))
