(import "../../preludes/delimited.lisp" [read-table])
(import "../../preludes/days.lisp" [parse-day])
(import "../../preludes/money.lisp" [parse-money])
(import "decide.lisp" [Expense])
(export import-batch ImportResult)

(type ImportResult {:records (Vector Expense)
                    :errors (Vector {:line Int :column Int :reason String})})
(define columns ["person" "category" "amount" "date" "receipt"])
(define reject-row [batch line column reason]
  (assoc batch :errors (conj batch.errors {:line line :column column :reason reason})))
(define valid-receipt [s] (if (= s "yes") true (if (= s "no") true (= s "unknown"))))
(define decode-row [batch row]
  (if (not (= row.error "")) (reject-row batch row.line row.column row.error)
    (let [cells row.fields who (nth cells 0) category (nth cells 1)
          amount (nth cells 2) date (nth cells 3) receipt (nth cells 4)
          day (parse-day date.text) cents (parse-money amount.text)]
      (if (= who.text "") (reject-row batch row.line who.column "missing-person")
        (if (= category.text "") (reject-row batch row.line category.column "missing-category")
          (if (not cents.ok) (reject-row batch row.line amount.column "invalid-amount")
            (if (not day.ok) (reject-row batch row.line date.column "invalid-date")
              (if (not (valid-receipt receipt.text))
                (reject-row batch row.line receipt.column "invalid-receipt")
                (assoc batch :records
                  (conj batch.records {:person who.text :category category.text
                    :day day.value :cents cents.value :receipt receipt.text}))))))))))

(signature import-batch (-> String ImportResult))
(define import-batch [text]
  (reduce decode-row {:records [] :errors []} (read-table text ";" columns)))
