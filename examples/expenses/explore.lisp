(import "../../preludes/explore.lisp" [explore grid3])
(import "../../preludes/sequence.lisp" [sort-by])
(import "policy.lisp" [policy])
(import "decide.lisp" [decide])
(import "import.lisp" [import-batch])

; Compare status only; changes solely to reasons are outside this report.
(define lower-meal [rule] (if (= rule.name "meal") (assoc rule :limit 1500) rule))
(define original (get policy :categories))
(define revised (map lower-meal original))
(define status [rules line] (get (decide rules (get policy :org) line [] 20000) :decision))
(define before [line] (status original line))
(define after [line] (status revised line))
(define expense [amount category receipt]
  {:person "ana" :day 20000 :category category :receipt receipt :cents amount})
(define bounds {:cents [1500 1501 2000 5000 5001] :category ["meal" "travel"]
                :receipt ["no" "yes"] :person "ana" :day 20000 :today 20000 :prior 0
                :order "cents, category, receipt"})
(define bounded []
  (explore before after bounds
    (grid3 expense (get bounds :cents) (get bounds :category) (get bounds :receipt))))
(define sample [text]
  (let [batch (import-batch text)]
    (explore before after {:today 20000 :prior 0 :order "cents, then import order"
                           :records batch.records :excluded (count batch.errors)}
      (sort-by (fn [e] e.cents) batch.records))))
(bounded)
