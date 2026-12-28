(import "../../preludes/property.lisp" [property gen-int])
(import "../../preludes/test.lisp" [suite])
(import "../../preludes/set.lisp" [set-add set-has? set-union])
(suite "set laws"
  (property "membership" [x gen-int] (set-has? (set-add [] x) x))
  (property "idempotence" [x gen-int] (= (count (set-add [x] x)) 1))
  (property "union identity" [x gen-int] (= (set-union [x] []) [x])))
