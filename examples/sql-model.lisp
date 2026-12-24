(type CustomerFilter {:team String :minimum Int})
(type CustomerRow {:id Int :name String :active Bool})
(type CustomerRename {:id Int :name String})

(signature active-names (-> (Vector CustomerRow) (Vector String)))
(define active-names [rows]
  (map (fn [row] row.name) (filter (fn [row] row.active) rows)))

(error SqlFailure String)
(service Sql
  (signature Rename (-> CustomerRename (Effect (Vector CustomerRow) [SqlFailure])))
  (signature Customers (-> CustomerFilter (Effect (Vector CustomerRow) [SqlFailure]))))

(define customer-names [params]
  (effect (active-names (await (Sql.Customers params)))))

(define available-names [params]
  (catch (customer-names params) (SqlFailure problem) (succeed [])))

(define rename-and-list [change params]
  (do! [rows (Sql.Rename change)]
    (customer-names params)))
