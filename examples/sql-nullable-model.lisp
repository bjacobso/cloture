(type ContactFilter {:team (Nullable String) :minimum (Nullable Int) :enabled (Nullable Bool)})
(type ContactRow {:id Int :nickname (Nullable String) :rank (Nullable Int) :active (Nullable Bool)})

(signature contact-labels (-> (Vector ContactRow) (Vector String)))
(define contact-labels [rows]
  (map (fn [row] (nullable-or row.nickname "anonymous")) rows))

(error SqlFailure String)
(service Sql
  (signature Contacts (-> ContactFilter (Effect (Vector ContactRow) [SqlFailure]))))

(define contacts [params] (Sql.Contacts params))
(define all-contacts []
  (effect (contact-labels (await (Sql.Contacts {:team nil :minimum nil :enabled nil})))))
