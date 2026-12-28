; Stand in for the private unary bind, using only the one-pair form.
(define bind-one [action next] (do! [v action] (next v)))
(define-for-syntax chain [pairs i body]
  (if (= i (count pairs)) body
    (let [name (nth pairs i) action (nth pairs (+ i 1))
          params `[~name] rest (chain pairs (+ i 2) body)]
      `(bind-one ~action (fn ~params ~rest)))))
(define-for-syntax sequence-actions [bindings body]
  (let [pairs (syntax-children bindings) n (count pairs)]
    (if (if (= (syntax-kind bindings) "vector") (= n (* 2 (quot n 2))) false)
      (chain pairs 0 body)
      (syntax-error bindings "expected name/action pairs"))))
(macro (then! bindings body)
  `~(compute (sequence-actions (syntax bindings) (syntax body))))
