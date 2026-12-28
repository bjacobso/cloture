; Direct style for atoms, suspension, one binding, if and strict binary calls.
(define-for-syntax lower-direct [expr]
  (if (= (syntax-kind expr) "atom") `(succeed ~expr)
    (let [xs (syntax-children expr) op (first xs) name (syntax-token op)]
      (if (= name "await!") (nth xs 1)
        (if (= name "if")
          (let [p (lower-direct (nth xs 1))
                yes (lower-direct (nth xs 2)) no (lower-direct (nth xs 3))]
            `(do! [test ~p] (if test ~yes ~no)))
          (if (= name "let")
            (let [pairs (syntax-children (nth xs 1))]
              (if (= (count pairs) 2)
                (let [key (first pairs) value (lower-direct (nth pairs 1))
                      body (lower-direct (nth xs 2))]
                  `(do! [~key ~value] ~body))
                (syntax-error expr "expected one pair")))
          (if (= (count xs) 3)
            (let [a (lower-direct (nth xs 1)) b (lower-direct (nth xs 2))]
              `(do! [left ~a right ~b] (succeed (~op left right))))
            (if (= name "succeed") `(succeed ~expr)
              (syntax-error expr "unsupported direct expression")))))))))
(macro (direct! body)
  `(do! [start (succeed nil)] ~(compute (lower-direct (syntax body)))))
