(type (Box a) (Tagged (Pack a)))
(typeclass (Combine a b) (signature combine (-> a b String)))
(instance (Combine Int Bool)
  (define combine [n enabled] (if enabled (str "yes:" n) "no")))

(instance (Combine (Box a) b) :where [(Combine a b)]
  (define combine [box y]
    (match box (Pack x) (str "box:" (combine x y)))))

(instance (Combine (Vector a) (Box b)) :where [(Combine a b)]
  (define combine [items box]
    (match box (Pack y) (combine (first items) y))))

(define join combine)
[(join (Pack (Pack 42)) true) (join (conj [7] 9) (Pack true))]
