(export entity)

(type EntityIR {:name Symbol :fields Type})

(form (entity name fields)
  :types {:name Symbol :fields Type}
  :ir EntityIR
  {:name name :fields fields})
