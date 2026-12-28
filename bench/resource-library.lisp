(define-for-syntax part [spec i] (nth (syntax-children spec) i))
; No typed failure from the body. Release can still fail.
(macro (scope! spec body)
  `(do! [~(compute (part (syntax spec) 0))
         ~(compute (part (syntax spec) 1))
         value ~body
         closed ~(compute (part (syntax spec) 2))]
     (succeed (if (= closed nil) value value))))

; Body and release can both raise Oops. Limit the catch to the body
; so a failed close on the success path cannot trigger a second close.
(macro (scope-oops! spec body)
  `(do! [~(compute (part (syntax spec) 0))
         ~(compute (part (syntax spec) 1))
         value (catch ~body (Oops original)
                 (do! [ignored (catch ~(compute (part (syntax spec) 2))
                                      (Oops later) (succeed nil))]
                   (match original (Oops n) (fail (Oops n)))))
         closed ~(compute (part (syntax spec) 2))]
     (succeed (if (= closed nil) value value))))
