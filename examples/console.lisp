(error ConsoleUnavailable {:message String})

(service Console
  (: print (-> String (Effect Unit [ConsoleUnavailable] []))))

(: log (-> String (Effect Unit [ConsoleUnavailable] [Console.print])))
(define log [message]
  (do! [_ (Console.print message)] (succeed nil)))

(run-effect
  (catch
    (provide {:Console.print (fn [text] nil)} (log "hello"))
    (ConsoleUnavailable problem)
    (succeed nil)))
