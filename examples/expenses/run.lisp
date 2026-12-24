(import "journeys.lisp" [cases])

(import "policy.lisp" [policy])
(import "decide.lisp" [decide])
(import "../../preludes/text.lisp" [split])
(import "../../preludes/money.lisp" [parse-money])

; APP-1 supplies just one raw form: a quoted amount. APP-7 generalizes this.
(define raw-result [s]
  (let [fields (split s "\"")
        value (parse-money (if (= (count fields) 3) (nth fields 1) ""))]
    {:decision (if (= s "") "empty" "invalid")
     :reasons (if (= s "") [] [(if value.ok "invalid-row" "invalid-amount")])
     :route [] :next "" :totals []}))

(define assess [input]
  (if (= (count input.lines) 0) (raw-result input.raw)
    (let [line (first input.lines)]
      (decide (get policy :categories) (get policy :org) line
              [{:key line.category :value input.prior}] input.day))))

(define check-case [test]
  (let [d (assess test.input)
        result {:decision d.decision :reasons d.reasons :route d.route}]
    {:name test.name :passed (= result test.expected) :expected test.expected :actual d}))
(define results (map check-case cases))
{:failed (count (filter (fn [r] (not r.passed)) results)) :results results}
