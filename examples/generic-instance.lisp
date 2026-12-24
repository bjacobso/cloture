(type (Box a) (Tagged (Packed a)))
(typeclass (Describe a) (signature describe (-> a String)))
(instance (Describe Int) (define describe [n] (str "int:" n)))
(instance (Describe (Box a)) :where [(Describe a)]
  (define describe [box]
    (match box (Packed value) (str "box:" (describe value)))))
(define show describe)
(show (Packed (Packed 42)))
