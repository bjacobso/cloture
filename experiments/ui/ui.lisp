; Wire subset: one column, at most one input. Keys double as event targets.
(type Widget {:kind String :key String :label String :value String :active Bool})
(type View (Vector Widget))
(type Event {:target String :value String})

(signature heading (-> String String Widget))
(define heading [key label]
  {:kind "heading" :key key :label label :value "" :active false})

; A highlighted heading reserves extra vertical space above the next row.
(signature banner (-> String String Widget))
(define banner [key label] (assoc (heading key label) :active true))

(signature field (-> String String String Widget))
(define field [key hint value]
  {:kind "field" :key key :label hint :value value :active false})

(signature toggle (-> String String Bool Widget))
(define toggle [key label active]
  {:kind "toggle" :key key :label label :value "" :active active})
