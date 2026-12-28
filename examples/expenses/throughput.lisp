(import "policy.lisp" [policy])
(import "decide.lisp" [decide])
(import "import.lisp" [import-batch])
(import "../../preludes/delimited.lisp" [read-table])

; Independent submissions with zero prior spend. The caller carries the
; report across chunks. Totals are bounded by the seeded workload.
(define zero [] {:approved 0 :rejected 0 :review 0 :missing 0 :errors 0 :cents 0})
(define accumulate [today]
  (fn [a line]
    (let [d (decide (get policy :categories) (get policy :org) line [] today)]
      (if (= d.decision "approved")
        (assoc (assoc a :approved (+ a.approved 1)) :cents (+ a.cents line.cents))
        (if (= d.decision "rejected") (assoc a :rejected (+ a.rejected 1))
          (if (= d.decision "review") (assoc a :review (+ a.review 1))
            (assoc a :missing (+ a.missing 1))))))))
(define process-batch [text today prior]
  (let [batch (import-batch text)]
    (reduce (accumulate today) (assoc prior :errors (+ prior.errors (count batch.errors))) batch.records)))

; Profile cumulative stages without returning large tables across the ABI.
(define scan-count [text]
  (count (read-table text ";" ["person" "category" "amount" "date" "receipt"])))
(define import-count [text] (count (get (import-batch text) :records)))
