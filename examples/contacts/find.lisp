(import "../../preludes/sql.lisp" [sql-query])
(sql-query Find Lookup Contact (Vector Contact) contacts
  "SELECT id,name FROM contacts WHERE id=:id")
Find
