; A journey runs the same pure function as the application.
(export journey run-journeys)

(define journey [title input expected]
  {:name title :input input :expected expected})

(define run-journeys [decide cases]
  (let [results (map (fn [test]
                       (let [actual (decide test.input)]
                         {:name test.name :passed (= actual test.expected)
                          :expected test.expected :actual actual}))
                     cases)]
    {:results results
     :failed (count (filter (fn [result] (not result.passed)) results))}))
