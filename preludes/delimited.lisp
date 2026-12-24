; One record per physical line. A malformed quote cannot consume the next row.
; Columns count Unicode scalars from 1. Quoted fields start at the opening quote.
(import "text.lisp" [ends-with? slice])
(export read-table read-row)

(define cell [s] {:column s.start :text s.text})
(define advance [s mode text]
  {:mode mode :text text :start s.start :pos (+ s.pos 1) :fields s.fields :error ""})
(define consume [sep]
  (fn [s c]
    (if (not (= s.error "")) s
      (if (= s.mode "quoted")
        (if (= c "\"") (advance s "closed" s.text) (advance s "quoted" (str s.text c)))
        (if (= c sep)
          {:mode "start" :text "" :start (+ s.pos 1) :pos (+ s.pos 1)
           :fields (conj s.fields (cell s)) :error ""}
          (if (= c "\"")
            (if (= s.mode "start") (advance s "quoted" "")
              (if (= s.mode "closed") (advance s "quoted" (str s.text c))
                (assoc s :error "unexpected-quote")))
            (if (= s.mode "closed") (assoc s :error "after-quote")
              (advance s "plain" (str s.text c)))))))))

(define bad-row [line column reason]
  {:line line :column column :error reason :fields []})
(define read-row [line text sep width]
  (let [s (reduce (consume sep)
             {:mode "start" :text "" :pos 1 :start 1 :fields [] :error ""} (text-chars text))
        cells (conj s.fields (cell s))]
    (if (not (= s.error "")) (bad-row line s.pos s.error)
      (if (= s.mode "quoted") (bad-row line s.start "unclosed-quote")
        (if (< (count cells) width) (bad-row line s.pos "missing-field")
          (if (> (count cells) width)
            (bad-row line (get (nth cells width) :column) "extra-field")
            {:line line :column 1 :error "" :fields cells}))))))

(define break-line [a c]
  (if (= c "\n") {:lines (conj a.lines a.text) :text ""}
    {:lines a.lines :text (str a.text c)}))
(define field-text [f] f.text)
(define accept-line [sep header]
  (fn [a raw]
    (let [n (+ a.line 1)
          text (if (ends-with? raw "\r")
                 (match (slice raw 0 (- (count (text-chars raw)) 1)) (Some s) s None raw) raw)]
      (if (= text "") (assoc a :line n)
        (let [row (read-row n text sep (count header))]
          (if a.header
            {:line n :header true :rows (conj a.rows row)}
            (let [ok (= (map field-text row.fields) header)]
              {:line n :header true :rows
                (if ok [] [(bad-row n row.column "invalid-header")])})))))))

; Empty lines are skipped. A mismatched header is reported; subsequent
; records are always decoded in the caller's declared column order.
(define read-table [text sep header]
  (if (not (= (count (text-chars sep)) 1)) [(bad-row 1 1 "invalid-separator")]
    (let [parts (reduce break-line {:lines [] :text ""} (text-chars text))
          result (reduce (accept-line sep header) {:line 0 :header false :rows []}
                         (conj parts.lines parts.text))]
      result.rows)))
