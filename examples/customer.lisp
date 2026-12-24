(import "../preludes/entities.lisp" [entity])

(entity Customer {:name String :active Bool})

(define display-name [customer] (get customer :name))

(error MissingCustomer {:id Int})
(service Directory
  (: lookup (-> Int (Effect {:name String :active Bool}))))

(define lookup-name [id]
  (catch
    (do! [customer (Directory.lookup id)]
      (if (get customer :active)
        (succeed (display-name customer))
        (fail (MissingCustomer {:id id}))))
    (MissingCustomer problem)
    (succeed "unavailable")))

Customer
