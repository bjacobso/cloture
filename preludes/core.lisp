; A prelude is an ordinary file loaded before the application.
(export square sum field identity compose)
(define identity [x] x)
(define compose [f g] (fn [x] (f (g x))))
(define square [x] (* x x))
(define sum [items] (reduce + 0 items))
(define field [key] (fn [record] (get record key)))
