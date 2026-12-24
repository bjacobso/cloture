(error Missing Int)
(service Store (: read (-> Int (Effect Int))))

; Each call changes a to (Vector a) and swaps both callback rows.
(: descend
  (where (has Missing e f) (has Store.read r s)
    (-> a Int
        (-> Int (Effect Int [& e] [& r]))
        (-> Int (Effect Int [& f] [& s]))
        (Effect Int [& (without e Missing) & (without f Missing)]
                    [& (without r Store.read) & (without s Store.read)]))))
(define descend [value n first next]
  (if (= n 0)
      (provide {:Store.read (fn [x] (+ x 1))}
        (catch (do! [v (first 40)] (next v))
          (Missing problem) (succeed -1)))
      (descend [value] (- n 1) next first)))

(define step [x] (if (= x 40) (fail (Missing x)) (succeed (+ x 1))))
[(run-effect (descend true 2 Store.read step))
 (run-effect (descend 0 3 Store.read step))]
