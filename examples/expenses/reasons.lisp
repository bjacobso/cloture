(import "journeys.lisp" [cases])
(import "../../preludes/dict.lisp" [dict-get dict-put])
(import "../../preludes/set.lisp" [set-union])
(import "../../preludes/sequence.lisp" [sort-by])

; Count affected journeys once per reason, most common first.
(define tally [totals test]
  (reduce (fn [d reason] (dict-put d reason (+ 1 (dict-get d reason 0))))
          totals (set-union [] (get test.expected :reasons))))
(sort-by (fn [entry] (- 0 entry.value)) (reduce tally [] cases))
