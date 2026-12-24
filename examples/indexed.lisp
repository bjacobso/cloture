(type (Expr a)
  (Tagged
    (LitInt Int :returns (Expr Int))
    (LitBool Bool :returns (Expr Bool))
    (Add (Expr Int) (Expr Int) :returns (Expr Int))
    (Equal (Expr Int) (Expr Int) :returns (Expr Bool))
    (Choose (Expr Bool) (Expr a) (Expr a) :returns (Expr a))))

(signature evaluate (-> (Expr a) a))
(define evaluate [e]
  (match e
    (LitInt n) n
    (LitBool b) b
    (Add x y) (+ (evaluate x) (evaluate y))
    (Equal x y) (= (evaluate x) (evaluate y))
    (Choose c t f) (if (evaluate c) (evaluate t) (evaluate f))))

(evaluate (Choose (Equal (LitInt 5) (LitInt 5))
                  (Add (LitInt 40) (LitInt 2))
                  (LitInt 0)))
