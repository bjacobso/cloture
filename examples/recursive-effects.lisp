(error Missing Int)
(service Store (: read (-> Int (Effect Int))))

; The cycle requires Missing and Store.read. Either callback can supply
; either label. Only the selected base case installs its local handler.
(define recover [f g n]
  (if (= n 0)
      (catch (do! [v (f 40)] (g v)) (Missing e) (succeed 42))
      (supply f g (- n 1))))

(define supply [f g n]
  (if (= n 0)
      (provide {:Store.read (fn [x] (+ x 1))} (do! [v (f 40)] (g v)))
      (recover f g (- n 1))))

(define step [x]
  (if (= x 40) (fail (Missing x)) (succeed (+ x 1))))

(define finish [action]
  (provide {:Store.read (fn [x] (+ x 2))}
    (catch action (Missing e) (succeed -1))))

[(run-effect (finish (recover step Store.read 2)))
 (run-effect (finish (recover step Store.read 1)))
 (run-effect (finish (supply Store.read step 2)))
 (run-effect (finish (supply Store.read step 1)))]
