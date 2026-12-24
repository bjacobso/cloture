(define total [base & amounts]
  (reduce + base amounts))

(define receipt [name & amounts]
  (fn [] {:name name :items amounts :total (reduce + 0 amounts)}))

(let [invoice (receipt "Ada" 12 30)]
  {:empty (total 0) :sum (total 10 12 20) :invoice (invoice)})
