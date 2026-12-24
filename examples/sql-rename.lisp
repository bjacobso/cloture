(import "../preludes/sql.lisp" [sql-query])

(sql-query Rename CustomerRename CustomerRow (Vector String) active-names
  "UPDATE customers SET name = :name WHERE id = :id RETURNING id, name, active")

Rename
