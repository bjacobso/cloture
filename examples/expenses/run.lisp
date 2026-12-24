(import "journeys.lisp" [cases])

; Replace this placeholder with the real decision function in APP-6.
(define pending [test] {:name test.name :status "unimplemented"})
{:unimplemented (count cases) :results (map pending cases)}
