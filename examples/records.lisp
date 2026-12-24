(define ana {:name "Ana" :active false})
(define active-ana (assoc ana :active true))
[(get ana :active) (get active-ana :active)]
