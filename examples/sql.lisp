(import "../preludes/sql.lisp" [sql-query])

(sql-query Customers CustomerFilter CustomerRow (Vector String) active-names
  "SELECT id, name, active FROM customers WHERE team = :team AND id >= :minimum ORDER BY id")

Customers
