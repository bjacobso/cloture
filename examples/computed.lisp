; Fold a duration and its label into a literal record during expansion.
(macro (deadline name days)
  `(define ~name
     ~(compute {:label (str days " days") :delay-ms (* days 86400000)})))
(deadline Reminder 2)
Reminder
