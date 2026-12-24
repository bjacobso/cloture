(import "journeys.lisp" [cases])

(import "policy.lisp" [policy])
(import "decide.lisp" [decide])
(import "import.lisp" [import-batch])

(define submit-line [input line]
  (decide (get policy :categories) (get policy :org) line
          [{:key line.category :value input.prior}] input.day))

(define assess [input]
  (if (> (count input.lines) 0) (submit-line input (first input.lines))
    (let [batch (import-batch (str "person,category,date,amount,receipt,project\n" input.raw))]
      (if (> (count batch.records) 0) (submit-line input (first batch.records))
        {:decision (if (= (count batch.errors) 0) "empty" "invalid")
         :reasons (map (fn [e] e.reason) batch.errors) :route [] :next "" :totals []}))))

(define check-case [test]
  (let [d (assess test.input)
        result {:decision d.decision :reasons d.reasons :route d.route}]
    {:name test.name :passed (= result test.expected) :expected test.expected :actual d}))
(define results (map check-case cases))
{:failed (count (filter (fn [r] (not r.passed)) results)) :results results}
