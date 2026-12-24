(type Change {:amounts (Vector Int) :note String})
(: adjust (-> Int Bool Change (Effect Int [Missing Rejected] [Users.find Users.save])))
(define adjust [id add change]
  (do! [user (Users.find id)]
    (Users.save (if add
                    (reduce + user.score change.amounts)
                    (reduce + 0 change.amounts)))))

(: echo (-> String String (Effect {:text String :label String})))
(define echo [text label] (succeed {:text text :label label}))
