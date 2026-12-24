(define users
  [{:name "Ana" :active true}
   {:name "Bo" :active false}
   {:name "Kai" :active true}])

(let [active (filter (field :active) users)]
  (map (field :name) active))
