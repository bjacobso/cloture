(error Missing {:id Int})
(service Store
  (: read (-> Int (Effect Int [] [])))
  (: write (-> Int (Effect Int [] []))))

(: missing (-> Int (Effect Int [Missing] [])))
(define missing [id] (fail (Missing {:id id})))

(define copy [id]
  (do! [value (catch (missing id)
                  (Missing problem)
                  (match problem (Missing row) (Store.read row.id)))]
    (Store.write value)))

(let [offset 2]
  (run-effect
    (provide {:Store.read (fn [id] (* id 10))}
      (provide {:Store.write (fn [value] (+ value offset))}
        (copy 4)))))
