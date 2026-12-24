(error Missing Int)

(: recover-chain
  (where (has Missing e f)
    (-> (-> Int (Effect Int [& e] [& r]))
        (-> Int (Effect Int [& f] [& s]))
        (Effect Int [& (without e Missing) & (without f Missing)] [& r & s]))))
(define recover-chain [first-step next-step]
  (catch (do! [n (first-step 40)] (next-step n))
    (Missing problem) (succeed 42)))

(define pure [n] (succeed (+ n 1)))
(define missing [n] (fail (Missing n)))

[(run-effect (recover-chain missing pure))
 (run-effect (recover-chain pure missing))
 (run-effect (recover-chain missing missing))]
