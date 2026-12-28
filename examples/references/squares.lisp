(import "../../preludes/test.lisp" [suite cases agrees-with])
(define square [n] (* n n))
(suite "external"
  (cases "squares" [-3 0 4]
    (fn [n]
      (agrees-with "square" {:input (str "" n) :output (str "" (square n))}))))
