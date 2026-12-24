(import "journeys.lisp" [cases])
(import "../../preludes/money.lisp" [format-money])
(import "../../preludes/days.lisp" [format-day])

; Preview the first submission before review.
(let [submission (get (first cases) :input) line (first submission.lines)]
  {:person line.person :amount (format-money line.cents) :date (format-day line.day)})
