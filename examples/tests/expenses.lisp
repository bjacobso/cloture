(import "../../preludes/test.lisp" [suite test expect])
(import "../expenses/journeys.lisp" :as desk)
(import "../expenses/engine.lisp" [assess])
(import "../../preludes/text.lisp" [join])
(export tests)

; The policy's decision, reason codes and approver IDs contain no separators.
(define outcome-text [decision reasons approver]
  (str (str decision "|") (str (join "," reasons) (str "|" approver))))
(define check-journey [row]
  (let [actual (assess row.input) expected row.expected]
    (test row.name
      (expect (outcome-text actual.decision actual.reasons actual.approver)
           => (outcome-text expected.decision expected.reasons expected.approver)))))
(define tests []
  (suite "expenses"
    (reduce (fn [xs ys] (concat xs ys)) [] (map check-journey desk/cases))))
(tests)
