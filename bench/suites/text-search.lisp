(import "../../preludes/test.lisp" [suite test cases expect])
(import "../../preludes/text.lisp" [split index-of pad-left])
(export checks)
(type Sample {:sep String :pieces (Vector String) :offset Int})
(type Result {:suite String :name String :site String :passed Bool :expected String :actual String :reference String})
(signature checks (-> String Int String (Vector Sample) (Vector Result)))
(define checks [s width padded rows]
  (suite "scalar text"
    (test "pad" (expect (pad-left "🙂" width "0") => padded))
    (cases "split" rows (fn [r] (expect (split s r.sep) => r.pieces)))
    (cases "index" rows (fn [r] (expect (index-of s r.sep) => r.offset)))))
