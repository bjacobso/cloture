(define prices [{:amount 12 :paid true}
                {:amount 5 :paid false}
                {:amount 30 :paid true}])
(define amount [invoice] (get invoice :amount))

(let [paid (filter (fn [invoice] (get invoice :paid)) prices)
      amounts (map amount paid)]
  {:amounts amounts :total (reduce + 0 amounts)})
