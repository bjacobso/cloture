(type Order {:id Int :amount Int})
(type (Maybe a) (Tagged (Some a) None))

(: total (-> (Maybe Order) Int))
(define total [order]
  (match order
    (Some item) (get item :amount)
    None 0))

[(total (Some {:id 7 :amount 45})) (total (None))]
