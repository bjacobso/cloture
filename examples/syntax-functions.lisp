(define-for-syntax days-ms [days] (* days 86400000))
(define-for-syntax deadlines [n]
  (if (= n 0) [] (conj (deadlines (- n 1)) (days-ms n))))
(macro (schedule name count)
  `(define ~name ~(compute (deadlines count))))
(schedule Reminders 3)
Reminders
