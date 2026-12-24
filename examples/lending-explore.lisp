(import "../preludes/lending.lisp" [loan-rule decide-loan])
(import "../preludes/sequence.lisp" [flat-map take])

; Revise only the book limit. Keep the collection and term identical.
(loan-rule Books 5 21)
(define revised (assoc Books :limit 4))
(define compare-loan [account]
  {:account account
   :before (decide-loan Books account)
   :after (decide-loan revised account)})

; Enumerate in lexicographic order: borrowed, day, overdue (false first).
(define bounds {:borrowed [0 1 2 3 4 5 6] :today [0 1 100] :overdue [false true]})
(define accounts
  (flat-map (fn [n]
    (flat-map (fn [day]
      (map (fn [late] {:borrowed n :today day :overdue late}) (get bounds :overdue)))
      (get bounds :today)))
    (get bounds :borrowed)))
(define changed
  (filter (fn [pair] (if (= pair.before pair.after) false true))
          (map compare-loan accounts)))

{:bounds bounds :checked (count accounts) :changed (count changed) :minimal (take 1 changed)}
