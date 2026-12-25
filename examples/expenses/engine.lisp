(import "policy.lisp" [policy])
(import "decide.lisp" [decide Expense Decision Totals])
(import "import.lisp" [import-batch])
(import "../../preludes/expenses.lisp" [Category])
(import "../../preludes/org.lisp" [Org])
(export configuration evaluate assess report)

(type Submission {:today Int :prior Int :lines (Vector Expense) :raw String})
(type Outcome {:decision String :reasons (Vector String) :approver String})
(type Journey {:name String :input Submission :expected Outcome})
(type Observation {:name String :passed Bool :expected Outcome :actual Decision})

(define configuration [] policy)
(signature evaluate (-> (Vector Category) Org Expense Totals Int Decision))
(define evaluate [categories org line totals today]
  (decide categories org line totals today))

(signature submit-line (-> Submission Expense Decision))
(define submit-line [input line]
  (evaluate (get policy :categories) (get policy :org) line
            [{:key line.category :value input.prior}] input.today))

(signature assess (-> Submission Decision))
(define assess [input]
  (if (> (count input.lines) 0) (submit-line input (first input.lines))
    (let [batch (import-batch (str "person;category;amount;date;receipt\n" input.raw))]
      (if (> (count batch.records) 0) (submit-line input (first batch.records))
        {:decision (if (= (count batch.errors) 0) "empty" "invalid")
         :reasons (map (fn [e] e.reason) batch.errors) :approver "" :totals []}))))

(signature check-case (-> Journey Observation))
(define check-case [test]
  (let [d (assess test.input) expected test.expected
        passed (if (= d.decision expected.decision)
                 (if (= d.approver expected.approver) (= d.reasons expected.reasons) false) false)]
    {:name test.name :passed passed :expected expected :actual d}))

(signature report (-> (Vector Journey) {:failed Int :results (Vector Observation)}))
(define report [cases]
  (let [results (map check-case cases)]
    {:failed (count (filter (fn [r] (not r.passed)) results)) :results results}))
