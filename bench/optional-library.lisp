(type (Maybe a) (Tagged (Present a) Absent))
(define or-else [item fallback]
  (match item (Present value) value Absent fallback))
