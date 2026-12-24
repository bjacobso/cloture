(error Missing {:id Int})
(service Cache (: read (-> Int (Effect Int))))
(service Store (: read (-> Int (Effect Int))))

; The cache can delegate to the surrounding store or fail locally.
(define cached [id]
  (if (= id 0) (fail (Missing {:id id})) (Store.read id)))

(define lookup [id]
  (handle {:Cache.read cached
           :Missing (fn [problem]
                      (match problem (Missing row) (Store.read (+ row.id 4))))}
    (do! [n (Cache.read id)] (succeed (+ n 2)))))

(define demo [id]
  (run-effect (provide {:Store.read (fn [n] (* n 10))} (lookup id))))

[(demo 4) (demo 0)]
