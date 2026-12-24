(export limits threshold Threshold)

; A typed expression macro captures the field name without looking it up.
(type Threshold {:key Symbol :min Int})
(macro (threshold field n)
  :types {:field Symbol :n Int}
  :ir Threshold
  {:key field :min n})

; One declaration produces two independently usable rules.
(macro (limits low high field n)
  `(declarations
     (define ~low (threshold ~field ~n))
     (define ~high (threshold ~field (+ ~n 1)))))
