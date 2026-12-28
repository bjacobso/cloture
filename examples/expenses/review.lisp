(import "../../examples/expenses/import.lisp" [import-batch])
(import "../../examples/expenses/decide.lisp" [Expense decide])
(import "../../examples/expenses/policy.lisp" [policy])
(import "../../preludes/text.lisp" [index-of lower join trim])
(import "../../preludes/money.lisp" [format-money sum-cents])
(import "../../preludes/dict.lisp" [dict-get dict-put])

(type Review {:id String :expense Expense :override String :note String})
(type Model {:queue (Vector Review) :selected String :query String :category String :status String
             :note String :errors Int :summary Bool :today Int})
; Default sample date: 2024-10-04. A host may supply the day through init-at.
(signature init-at (-> Int Model))
(define init-at [today] {:queue [] :selected "" :query "" :category "" :status ""
                         :note "" :errors 0 :summary false :today today})
(signature init (-> Model))
(define init [] (init-at 20000))
(define entry [rows e]
  (conj rows {:id (str "line-" (+ 1 (count rows))) :expense e :override "" :note ""}))
(define ingest [today text]
  (let [batch (import-batch text)]
    (assoc (assoc (init-at today) :queue (reduce entry [] batch.records)) :errors (count batch.errors))))
(define next-status [s]
  (if (= s "") "review" (if (= s "review") "approved"
    (if (= s "approved") "rejected" (if (= s "rejected") "missing" "")))))
(define next-category [s] (if (= s "") "meal" (if (= s "meal") "travel" "")))
(define revise-line [id note verdict]
  (fn [r] (if (= id r.id) (assoc (assoc r :override verdict) :note note) r)))
(define back [m] (assoc (assoc (assoc m :selected "") :note "") :summary false))
(define record-choice [m verdict]
  (if (= (trim m.note) "") m
    (assoc (back m) :queue (map (revise-line m.selected (trim m.note) verdict) m.queue))))
(define has-id [id] (fn [r] (= r.id id)))
(define select-line [m id]
  (let [found (filter (has-id id) m.queue)]
    (if (= (count found) 0) m
      (assoc (assoc m :selected id) :note (get (first found) :note)))))
(signature update (-> Model Event Model))
(define update [m event]
  (let [key event.target]
    (if (= key "import") (ingest m.today event.value)
    (if (= key "search") (assoc m :query event.value)
    (if (= key "status") (assoc m :status (next-status m.status))
    (if (= key "category") (assoc m :category (next-category m.category))
    (if (= key "summary") (assoc m :summary true)
    (if (= key "back") (back m)
    (if (= key "note") (assoc m :note event.value)
    (if (= key "approve") (record-choice m "approved")
    (if (= key "reject") (record-choice m "rejected")
      (select-line m key))))))))))))

; Policy recommendations are recomputed from the retained input on each view.
; Edit this function to try a different meal limit in cents.
(define meal-limit [configured] configured)
(define desk-rule [rule]
  (if (= rule.name "meal") (assoc rule :limit (meal-limit rule.limit)) rule))
(define current-policy [] (assoc policy :categories (map desk-rule (get policy :categories))))
(define describe-line [today]
  (fn [r]
    (let [e r.expense rules (current-policy)
          d (decide rules.categories rules.org e [] today)
          status (if (= r.override "") d.decision r.override)
          approver (if (= r.override "") (if (= d.approver "") "auto" d.approver) "reviewer")
          label (str (str e.person " ") (str (str e.category " ") (format-money e.cents)))]
      {:id r.id :label label :person e.person :status status :recommendation d.decision
       :reason (join ", " d.reasons) :approver approver :route d.approver :category e.category :cents e.cents})))
(define matches-filter [wanted value] (if (= wanted "") true (= wanted value)))
(define visible [query category status]
  (fn [r] (if (matches-filter category r.category)
    (if (matches-filter status r.status)
      (if (= query "") true
        (if (>= (index-of (lower r.person) query) 0) true
          (>= (index-of (lower r.category) query) 0))) false) false)))
(define line-widgets [widgets r]
  (let [items (conj widgets (toggle r.id (str (str r.label " · ") r.status) false))]
    (if (= r.reason "") items (conj items (heading (str "why-" r.id) r.reason)))))
(define choice [s] (if (= s "") "all" s))
(define queue-view [m rows]
  (let [shown (filter (visible (lower m.query) m.category m.status) rows)]
    (concat [(heading "total" (str (str "Expenses: " (count shown)) (str " · errors: " m.errors)))
             (field "search" "Search expenses" m.query)
             (toggle "status" (str "Status: " (choice m.status)) (not (= m.status "")))
             (toggle "category" (str "Category: " (choice m.category)) (not (= m.category "")))
             (toggle "summary" "Approved totals" false)]
            (reduce line-widgets [] shown))))
(define detail [m row]
  [(heading "line" row.label)
   (heading "policy" (str (str "Policy: " row.recommendation) (if (= row.route "") "" (str " · " row.route))))
   (heading "reason" (if (= row.reason "") "No policy exceptions" row.reason))
   (field "note" "Review note (required)" m.note)
   (toggle "approve" "Approve" (= row.status "approved"))
   (toggle "reject" "Reject" (= row.status "rejected"))
   (toggle "back" "Back to queue" false)])
(define add-total [key]
  (fn [totals r]
    (let [k (key r) prev (dict-get totals k {:ok true :value 0})]
      (dict-put totals k (if prev.ok (sum-cents [prev.value r.cents]) prev)))))
(define total-widget [prefix]
  (fn [r] (let [amount r.value]
    (heading (str prefix r.key) (str (str r.key ": ") (if amount.ok (format-money amount.value) "overflow"))))))
(define summary-view [rows]
  (let [approved (filter (fn [r] (= r.status "approved")) rows)
        categories (reduce (add-total (fn [r] r.category)) [] approved)
        people (reduce (add-total (fn [r] r.approver)) [] approved)]
    (concat [(toggle "back" "Back to queue" false) (heading "categories" "By category")]
      (concat (map (total-widget "category-") categories)
        (concat [(heading "people" "By approver")] (map (total-widget "person-") people))))))
(signature view (-> Model View))
(define view [m]
  (let [rows (map (describe-line m.today) m.queue)]
    (if m.summary (summary-view rows)
      (if (= m.selected "") (queue-view m rows)
        (detail m (first (filter (has-id m.selected) rows)))))))
