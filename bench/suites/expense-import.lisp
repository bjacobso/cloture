(import "../../preludes/test.lisp" [suite test expect])
(import "../../preludes/delimited.lisp" [read-table])
(import "../../examples/expenses/import.lisp" [import-batch])
(export checks)
(define pairs [text] (read-table text ";" ["left" "right"]))
(define checks [sample native]
  (let [batch (import-batch sample) records batch.records]
    (suite "import"
      (test "native agreement" (expect batch => native))
      (test "sample"
        (expect (count records) => 32)
        (expect batch.errors =>
          [{:line 4 :column 16 :reason "invalid-date"}
           {:line 10 :column 10 :reason "invalid-amount"}
           {:line 14 :column 1 :reason "missing-person"}
           {:line 18 :column 27 :reason "invalid-receipt"}
           {:line 22 :column 29 :reason "unclosed-quote"}
           {:line 26 :column 28 :reason "missing-field"}
           {:line 30 :column 33 :reason "extra-field"}
           {:line 40 :column 31 :reason "after-quote"}])
        (expect (get (nth records 1) :person) => "sam")
        (expect (get (nth records 3) :cents) => 123450)
        (expect (get (nth records 5) :receipt) => "unknown")
        (expect (get (nth records 31) :cents) => 2750))
      (test "blank" (expect (import-batch "\r\n\n") => {:records [] :errors []}))
      (test "quotes"
        (expect (pairs "\r\nleft;right\r\n\r\n\"🧾;x\";\"a\"\"b\"\r\né;\"z\"x\nok;\n") =>
          [{:line 4 :column 1 :error "" :fields [{:column 1 :text "🧾;x"} {:column 7 :text "a\"b"}]}
           {:line 5 :column 6 :error "after-quote" :fields []}
           {:line 6 :column 1 :error "" :fields [{:column 1 :text "ok"} {:column 4 :text ""}]}])
        (expect (map (fn [r] {:line r.line :column r.column :error r.error})
                     (pairs "bad;header\na;b\"c\n")) =>
          [{:line 1 :column 1 :error "invalid-header"} {:line 2 :column 4 :error "unexpected-quote"}])))))
