(import "../../preludes/test.lisp" [suite test cases expect expect-error])
(suite "arithmetic"
  (test "sum" (expect (+ 1 2) => 3) (expect (+ 0 0) => 0))
  (cases "double" [{:n 3 :answer 6} {:n -2 :answer -4}]
    (fn [row] (expect (* row.n 2) => row.answer)))
  (test "located error"
    (expect-error {:error "bad digit" :next 2} "bad digit" 2)))
