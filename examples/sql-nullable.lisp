(import "../preludes/sql.lisp" [sql-query])

(sql-query Contacts ContactFilter ContactRow (Vector String) contact-labels
  "SELECT id, nickname, rank, active FROM contacts WHERE (:team IS NULL OR team = :team) AND (:minimum IS NULL OR rank >= :minimum) AND (:enabled IS NULL OR active = :enabled) ORDER BY id")

Contacts
