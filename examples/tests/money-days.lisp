(import "../../preludes/test.lisp" [suite test cases expect])
(import "../../preludes/money.lisp" [parse-money format-money sum-cents percent])
(import "../../preludes/days.lisp" [parse-day format-day days-between day-of-week])
(export tests days amounts read-day read-money total share difference)

; Keep both fields observable, including the payload of a rejected parse.
(type Answer {:ok Bool :value Int})
(signature answer (-> Answer String))
(define answer [r] (str (if r.ok "ok:" "invalid:") r.value))
(signature money-result (-> String Answer String))
(define money-result [s parsed] (str (str s "|") (answer parsed)))
(signature day-result (-> String Answer Int String))
(define day-result [s parsed weekday] (str (str (money-result s parsed) "|") weekday))

(type DateCase {:n Int :text String :parsed Answer :weekday Int})
(type AmountCase {:n Int :text String :parsed Answer})
(type Observation {:site String :passed Bool :expected String :actual String :reference String})
(signature check-day (-> DateCase Observation))
(define check-day [row]
  (let [s (format-day row.n)]
    (expect (day-result s (parse-day s) (day-of-week row.n))
            => (day-result row.text row.parsed row.weekday))))
(signature check-money (-> AmountCase Observation))
(define check-money [row]
  (let [s (format-money row.n)]
    (expect (money-result s (parse-money s)) => (money-result row.text row.parsed))))
(define days [rows] (suite "days" (cases "calendar" rows check-day)))
(define amounts [rows] (suite "money" (cases "amount" rows check-money)))
(define read-money [s expected]
  (suite "money" (test s (expect (answer (parse-money s)) => (answer expected)))))
(define read-day [s expected]
  (suite "days" (test s (expect (answer (parse-day s)) => (answer expected)))))
(define total [ns expected]
  (suite "money" (test "total" (expect (answer (sum-cents ns)) => (answer expected)))))
(define share [n rate expected]
  (suite "money" (test "percent" (expect (answer (percent n rate)) => (answer expected)))))
(define difference [a b expected]
  (suite "days" (test "difference" (expect (answer (days-between a b)) => (answer expected)))))

; The host can pass larger independent reference batches to the same suites.
(define tests []
  (let [bad {:ok false :value 0}]
    (reduce (fn [xs ys] (concat xs ys)) []
      [(days [{:n 0 :text "1970-01-01" :parsed {:ok true :value 0} :weekday 4}
              {:n 11016 :text "2000-02-29" :parsed {:ok true :value 11016} :weekday 2}])
       (amounts [{:n 123450 :text "1,234.50" :parsed {:ok true :value 123450}}
                 {:n -1 :text "-0.01" :parsed {:ok true :value -1}}])
       (read-day "1900-02-29" bad)
       (read-money "1,00.00" bad)
       (total [9223372036854775807 1] bad)
       (share -101 50 {:ok true :value -51})
       (difference 1 -1 {:ok true :value -2})])))
(tests)
