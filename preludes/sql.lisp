(export sql-query)

; A query describes the boundary. Its handler receives checked rows.
(type QueryIR
  {:name Symbol :params Type :row Type :output Type :handler Symbol :statement String})

(form (sql-query name params row output handler statement)
  :types {:name Symbol :params Type :row Type :output Type
          :handler (Ref (-> (Vector row) output)) :statement String}
  :ir QueryIR
  {:name name :params params :row row :output output :handler handler :statement statement})
