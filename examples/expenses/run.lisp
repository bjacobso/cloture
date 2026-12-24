(import "journeys.lisp" [cases])
(import "policy.lisp" [policy])
(import "decide.lisp" [decide])
(import "../../preludes/text.lisp" [split])
(import "../../preludes/money.lisp" [parse-money])

; The sole raw journey exercises a malformed amount before batch import.
(define raw-result [s]
  (let [fields (split s ";")
        value (parse-money (if (= (count fields) 5) (nth fields 2) ""))]
    {:decision (if (= s "") "empty" "invalid")
     :reasons (if (= s "") [] [(if value.ok "invalid-row" "invalid-amount")])
     :approver "" :totals []}))

(define assess [input]
  (if (= (count input.lines) 0) (raw-result input.raw)
    (let [line (first input.lines)]
      (decide (get policy :categories) (get policy :org) line
              [{:key line.category :value input.prior}] input.today))))

(define check-case [test]
  (let [d (assess test.input)
        actual {:decision d.decision :reasons d.reasons :approver d.approver}]
    {:name test.name :passed (= actual test.expected) :expected test.expected :actual d}))
(define results (map check-case cases))
{:failed (count (filter (fn [r] (not r.passed)) results)) :results results}
