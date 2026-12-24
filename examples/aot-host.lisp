(error Missing {:id Int})
(error Rejected {:score Int})
(service Users
  (: find (-> Int (Effect {:score Int} [Missing])))
  (: save (-> Int (Effect Int [Rejected]))))

(define increment 1)

(: chain (-> (-> a (Effect b [& e] [& r]))
             (-> b (Effect c [& f] [& s]))
             a (Effect c [& e & f] [& r & s])))
(define chain [first-step next-step id]
  (do! [user (first-step id)] (next-step user)))

(: recover-missing (-> (Effect Int [Missing & e] [& r]) (Effect Int [& e] [& r])))
(define recover-missing [action]
  (catch action
    (Missing problem)
    (match problem (Missing info) (succeed (- 0 info.id)))))

(define update [id]
  (recover-missing
    (chain Users.find (fn [user] (Users.save (+ user.score increment))) id)))
