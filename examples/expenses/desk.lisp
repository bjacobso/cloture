(import "import.lisp" [import-batch ImportResult])

(type Model {:batch ImportResult :query String :selected Int :note String})
(signature init (-> Model))
(define init [] {:batch {:records [] :errors []} :query "" :selected -1 :note ""})

(signature view (-> Model View))
(define view [model]
  (let [batch model.batch]
    [(heading "count" (str (count batch.records) " expenses"))
     (field "search" "Search expenses" model.query)]))

(signature update (-> Model Event Model))
(define update [model event]
  (if (= event.target "import")
    (assoc (init) :batch (import-batch event.value))
    (if (= event.target "search") (assoc model :query event.value) model)))
