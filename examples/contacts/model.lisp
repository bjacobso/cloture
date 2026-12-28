(type Contact {:id Int :name String})
(type Lookup {:id Int})
(error SqlFailure String)
(service Sql
  (: Create (-> Contact (Effect (Vector Contact) [SqlFailure])))
  (: Find (-> Lookup (Effect (Vector Contact) [SqlFailure]))))

(signature contacts (-> (Vector Contact) (Vector Contact)))
(define contacts [rows] rows)
(define find-contact [key] (Sql.Find key))
(define create-contact [row] (Sql.Create row))
(define create-pair [a b]
  (do! [first-row (Sql.Create a)
        second-row (Sql.Create b)]
    (succeed (conj first-row (first second-row)))))
