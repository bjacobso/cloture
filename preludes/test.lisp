; Test results are ordinary values. Hosts decide how to display them.
(export suite test cases expect expect-error agrees-with compare-values failure-count)

(macro (compare-values title expr wanted)
  `(let [got ~expr target ~wanted]
     {:name ~title :passed (= got target) :expected target :actual got}))
(macro (failure-count rows)
  `(count (filter (fn [r] (not r.passed)) ~rows)))

(type Check {:site String :passed Bool :expected String :actual String :reference String})
(type NamedCheck {:name String :site String :passed Bool :expected String :actual String :reference String})
(type Result {:suite String :name String :site String :passed Bool :expected String :actual String :reference String})

(define-for-syntax check-arrow [arrow]
  (if (= (syntax-token arrow) "=>") `true (syntax-error arrow "expected =>")))

; Bind both operands exactly once. Equality checks their types before display.
(macro (expect expr arrow wanted)
  `(let [got ~expr target ~wanted]
     {:site ~(syntax-site) :passed (if ~(compute (check-arrow (syntax arrow))) (= got target) false)
      :expected (str "" target) :actual (str "" got) :reference ""}))

; The host supplies the expectation. Keep unresolved requests failing closed.
; Both request fields are JSON texts; the host replaces expected with the reply.
(macro (agrees-with key expr)
  `(let [request ~expr]
     {:site ~(syntax-site) :passed false :expected request.input
      :actual request.output :reference ~key}))

; A parser reports a nonempty error and a zero-based position as data.
(macro (expect-error expr message position)
  `(let [got ~expr reason ~message offset ~position]
     {:site ~(syntax-site)
      :passed (if (= reason "") false (if (= got.error reason) (= got.next offset) false))
      :expected (str (str reason " at ") offset)
      :actual (str (str got.error " at ") got.next) :reference ""}))

(signature named-checks (-> String String (Vector Check) (Vector NamedCheck)))
(define named-checks [title site checks]
  (if (= (count checks) 0)
    [{:name title :site site :passed false :expected "at least one expectation" :actual "0" :reference ""}]
    (map (fn [r] {:name title :site r.site :passed r.passed :expected r.expected :actual r.actual :reference r.reference}) checks)))

(macro (test title checks ...)
  `(named-checks ~title ~(syntax-site) [~@checks]))

(macro (cases title rows check)
  `(named-checks ~title ~(syntax-site) (map ~check ~rows)))

(signature results (-> String String (Vector (Vector NamedCheck)) (Vector Result)))
(define results [title site groups]
  (let [all (reduce (fn [xs ys] (concat xs ys)) [] groups)]
    (if (= (count all) 0)
      [{:suite title :name "" :site site :passed false :expected "at least one expectation" :actual "0" :reference ""}]
      (map (fn [r] {:suite title :name r.name :site r.site :passed r.passed
                    :expected r.expected :actual r.actual :reference r.reference}) all))))

(macro (suite title groups ...)
  `(results ~title ~(syntax-site) [~@groups]))
