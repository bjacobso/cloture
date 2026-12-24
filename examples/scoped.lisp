(error Missing Int)
(error CloseFailed Int)
(service Files
  (: open (-> Int (Effect Int)))
  (: read (-> Int (Effect Int [Missing])))
  (: close (-> Int (Effect Unit [CloseFailed]))))

(define read-one [id]
  (with-resource [file (Files.open id) (Files.close file)]
    (effect (+ 1 (await (Files.read file))))))

(define demo [id]
  (run-effect
    (handle {:Files.open (fn [n] (succeed n))
             :Files.read (fn [n] (if (= n 0) (fail (Missing n)) (succeed n)))
             :Files.close (fn [n] (if (= n 1) (fail (CloseFailed n)) (succeed nil)))
             :Missing (fn [e] (succeed -1))
             :CloseFailed (fn [e] (succeed -2))}
      (read-one id))))

[(demo 41) (demo 0) (demo 1)]
