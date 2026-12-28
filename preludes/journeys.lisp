; A journey runs the same pure function as the application.
(import "test.lisp" [compare-values failure-count])
(export journey run-journeys)

(define journey [title input expected]
  {:name title :input input :expected expected})

(define run-journeys [decide cases]
  (let [results (map (fn [test]
                       (compare-values test.name (decide test.input) test.expected))
                     cases)]
    {:results results :failed (failure-count results)}))
