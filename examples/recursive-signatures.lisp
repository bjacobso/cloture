(error Missing Int)
(service Store (: read (-> Int (Effect Int))))

; Both signatures describe the same cycle. The second entry reverses
; the callbacks and uses its own names for the rows.
(: recover
  (where (has Missing e f) (has Store.read r s)
    (-> (-> Int (Effect Int [& e] [& r]))
        (-> Int (Effect Int [& f] [& s]))
        Int (Effect Int [& e & f] [& r & s]))))
(define recover [first next n]
  (if (= n 0)
      (catch (do! [x (first 40)] (next x)) (Missing e) (succeed 42))
      (supply next first (- n 1))))

(: supply
  (where (has Store.read a b) (has Missing x y)
    (-> (-> Int (Effect Int [& x] [& a]))
        (-> Int (Effect Int [& y] [& b]))
        Int (Effect Int [& y & x] [& b & a]))))
(define supply [next first n]
  (if (= n 0)
      (provide {:Store.read (fn [x] (+ x 1))} (do! [x (first 40)] (next x)))
      (recover first next (- n 1))))

(define step [x] (if (= x 40) (fail (Missing x)) (succeed (+ x 1))))
(define finish [action]
  (provide {:Store.read (fn [x] (+ x 2))}
    (catch action (Missing e) (succeed -1))))

[(run-effect (finish (recover Store.read step 1)))
 (run-effect (finish (supply Store.read step 1)))]
