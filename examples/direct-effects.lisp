(error Missing Int)
(service Store
  (: read (-> Int (Effect Int [Missing])))
  (: write (-> Int (Effect Int))))

; The write runs only after a successful read and only on the chosen path.
(define update [id save]
  (effect
    (let [value (await (Store.read id))]
      (if save (await (Store.write (+ value 2))) value))))

(define read-local [id]
  (if (= id 0) (fail (Missing id)) (succeed (* id 10))))

(define demo [id save]
  (run-effect
    (handle {:Store.read read-local
             :Store.write (fn [n] (succeed n))
             :Missing (fn [problem] (succeed -1))}
      (update id save))))

[(demo 4 true) (demo 4 false) (demo 0 true)]
