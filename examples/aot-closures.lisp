(define make-adder [offset]
  (fn [value] (+ offset value)))
(define twice [f value]
  (f (f value)))

(let [add-one (make-adder 1)
      add-ten (make-adder 10)]
  {:answer (twice add-one 40)
   :shifted (map add-ten [1 2 3])})
