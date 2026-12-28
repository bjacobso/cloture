(import "../preludes/lending.lisp" [loan-rule decide-loan])
(import "../preludes/explore.lisp" [grid3 explore])

; Revise only the book limit. Keep the collection and term identical.
(loan-rule Books 5 21)
(define revised (assoc Books :limit 4))
(define before [a] (decide-loan Books a))
(define after [a] (decide-loan revised a))
(define compare-loan [a] {:account a :before (before a) :after (after a)})

; Enumerate in lexicographic order: borrowed, day, overdue (false first).
(define bounds {:borrowed [0 1 2 3 4 5 6] :today [0 1 100] :overdue [false true]})
(define account [n day late] {:borrowed n :today day :overdue late})
(define comparison (explore before after bounds
  (grid3 account (get bounds :borrowed) (get bounds :today) (get bounds :overdue))))
{:bounds bounds :checked (get comparison :checked) :changed (get comparison :changed)
 :minimal (map (fn [p] (compare-loan p.input)) (get comparison :minimal))}
