(define lookup [id] (Users.find id))
(define save-score [score] (Users.save score))
(define version [] (succeed "v1"))

(define direct-update [id]
  (recover-missing
    (effect
      (let [user (await (Users.find id))]
        (await (Users.save (+ user.score increment)))))))

; A valid function that the manifest deliberately leaves private.
(define internal [id] (update id))

; Scores.load stays local. Only the operations introduced by the handler
; and its recovery clause cross the host boundary.
(service Scores (: load (-> Int (Effect Int))))
(define ensure-score [id]
  (handle {:Scores.load (fn [key]
                          (do! [user (Users.find key)] (succeed user.score)))
           :Missing (fn [problem]
                      (match problem (Missing info) (Users.save info.id)))}
    (Scores.load id)))
