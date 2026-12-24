(export price)
(define discount [n] (if (>= n 10) 2 0))
(define price [n] (* n (- 10 (discount n))))
