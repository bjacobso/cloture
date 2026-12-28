(import "sequence.lisp" [flat-map take])
(export grid3 explore)

; Enumerate ordered axes lexicographically, with the last varying fastest.
(define grid3 [make xs ys zs]
  (flat-map (fn [x]
    (flat-map (fn [y] (map (fn [z] (make x y z)) zs)) ys)) xs))

; The first changed input is minimal in the supplied finite order only.
(define compare-at [before after]
  (fn [input] {:input input :before (before input) :after (after input)}))
(define different [pair] (not (= pair.before pair.after)))
(define explore [before after bounds ordered]
  (let [cases (filter different (map (compare-at before after) ordered))]
    {:bounds bounds :checked (count ordered) :changed (count cases)
     :minimal (take 1 cases) :cases cases}))
