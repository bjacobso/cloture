(typeclass (Combine a b) (signature combine (-> a b String)))
(instance (Combine Int Bool) (define combine [x y] (if y (str "yes:" x) "no")))
(instance (Combine Bool Int) (define combine [x y] (if x (str "ok:" y) "skip")))
(define join [a b] (combine a b))
[(join 42 true) (join true 7)]
