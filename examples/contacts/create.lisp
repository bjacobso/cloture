(import "../../preludes/sql.lisp" [sql-query])
(sql-query Create Contact Contact (Vector Contact) contacts
  "INSERT INTO contacts(id,name) VALUES (:id,:name) RETURNING id,name")
Create
