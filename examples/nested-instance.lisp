(type (Batch a b) (Tagged (Rows a b)))
(typeclass (Score a b) (signature score (-> a b Int)))
(instance (Score Int Bool)
  (define score [n enabled] (if enabled n 0)))

; The fallback and the vector elements must have the same type.
(instance (Score (Batch (Vector a) a) b) :where [(Score a b)]
  (define score [batch flag]
    (match batch (Rows xs fallback)
      (score (if (= (count xs) 0) fallback (first xs)) flag))))

(define evaluate score)
[(evaluate (Rows [42] 0) true)
 (evaluate (Rows [] 7) true)
 (evaluate (Rows [(Rows [9] 0)] (Rows [] 1)) false)]
