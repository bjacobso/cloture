(define display-name [user]
  (get user :name))

(define active-names [users]
  (map display-name (filter (fn [user] (get user :active)) users)))
