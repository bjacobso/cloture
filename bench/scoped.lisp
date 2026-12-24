(error Missing Int)
(error CloseFailed Int)
(service Pool
  (: open (-> Int (Effect Int [Missing])))
  (: use (-> Int (Effect Int [Missing])))
  (: close (-> Int (Effect Unit [CloseFailed]))))

(define scoped [id]
  (catch
    (catch
      (with-resource [outer (Pool.open id) (Pool.close outer)]
        (with-resource [inner (Pool.open (+ id 1)) (Pool.close inner)]
          (Pool.use inner)))
      (Missing e) (succeed -1))
    (CloseFailed e) (succeed -2)))
