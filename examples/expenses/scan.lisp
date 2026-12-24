(import "journeys.lisp" [cases])

; A quoted amount can contain a comma. Give the row scanner each scalar
; in order, including quotes and separators, with no host preprocessing.
(define rows (map (fn [test] (get test.input :raw)) cases))
(map chars (filter (fn [row] (not (= row ""))) rows))
