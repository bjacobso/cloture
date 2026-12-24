(import "import.lisp" [import-batch ImportResult])
(import "policy.lisp" [policy])
(import "decide.lisp" [decide Expense])
(import "../../preludes/text.lisp" [index-of join slice trim])
(import "../../preludes/money.lisp" [format-money sum-cents])
(import "../../preludes/days.lisp" [format-day])
(import "../../preludes/dict.lisp" [dict-get dict-put])

(type Claim {:id String :line Expense :status String :reasons (Vector String)
             :reviewer String :remaining (Vector String) :note String})
(type Model {:batch ImportResult :queue (Vector Claim) :query String :selected String
             :note String :status String :category String :page Int :today Int})
(signature init (-> Model))
(define init [] {:batch {:records [] :errors []} :queue [] :query "" :selected ""
                 :note "" :status "" :category "" :page 0 :today 20000})

(define enqueue [today]
  (fn [state line]
    (let [key {:person line.person :month (slice (format-day line.day) 0 7)}
          prior (dict-get state.spent key [])
          d (decide (get policy :categories) (get policy :org) line prior today)
          item {:id (str "claim-" (+ (count state.rows) 1)) :line line :status d.decision
                :reasons d.reasons :reviewer d.next :remaining d.route :note ""}]
      {:rows (conj state.rows item)
       :spent (if (= d.decision "approved") (dict-put state.spent key d.totals) state.spent)})))

(define load-batch [today text]
  (let [batch (import-batch text)
        result (reduce (enqueue today) {:rows [] :spent []} batch.records)]
    (assoc (assoc (assoc (init) :today today) :batch batch) :queue result.rows)))

; Preview the policy against the original input, before manual review.
(signature replay-batch (-> Model Model))
(define replay-batch [m]
  (let [batch m.batch
        result (reduce (enqueue m.today) {:rows [] :spent []} batch.records)]
    (assoc m :queue result.rows)))

(define matches-claim [query status category]
  (fn [item]
    (let [line item.line]
      (if (if (= status "") false (not (= status item.status))) false
        (if (if (= category "") false (not (= category line.category))) false
          (if (= query "") true
            (>= (index-of (join " " [line.person line.category line.project item.note]) query) 0)))))))

(define claim-label [item]
  (let [line item.line label (join " · " [line.person line.category (format-money line.cents) item.status])]
    (if (= (count item.reasons) 0) label (str label (str " · " (join ", " item.reasons))))))

(define page-row [start]
  (fn [a item]
    {:i (+ a.i 1) :rows (if (if (< a.i start) true (>= a.i (+ start 4))) a.rows
      (conj a.rows (button item.id (claim-label item))))}))

(define visible [model]
  (filter (matches-claim model.query model.status model.category) model.queue))
(define queue-view [model]
  (let [matches (visible model)
        shown (reduce (page-row model.page) {:i 0 :rows []} matches)
        batch model.batch]
    (concat
      [(heading "count" (str (str (count matches) " claims · ") (str (count batch.errors) " import errors")))
       (field "search" "Search person, category, project or note" model.query)
       (button "status" (str "Status: " (if (= model.status "") "all" model.status)))
       (button "category" (str "Category: " (if (= model.category "") "all" model.category)))]
      (concat shown.rows
        [(button "next" (if (< (+ model.page 4) (count matches)) "Next page" "First page"))
         (button "totals" "Totals by category and approver")]))))

(define find-claim [id] (fn [item] (= item.id id)))
(define detail-view [item note]
  (let [line item.line
        details [(heading "line" (claim-label item))
                 (heading "project" (str (format-day line.day) (str " · " line.project)))
                 (heading "history" (str "Notes: " item.note))]]
    (concat details
      (if (= item.status "review")
        [(heading "reviewer" (str "Next reviewer: " item.reviewer))
         (field "note" "Review note required" note)
         (button "approve" "Approve") (button "reject" "Reject") (button "back" "Back to queue")]
        [(button "back" "Back to queue")]))))

; Accumulate approved cents only. An overflow stays visible in the report.
(define accumulate [d key cents]
  (let [previous (dict-get d key {:ok true :value 0})]
    (if previous.ok (dict-put d key (sum-cents [previous.value cents])) d)))
(define add-approved [a item]
  (if (not (= item.status "approved")) a
    (let [line item.line by (if (= item.reviewer "") "automatic" item.reviewer)]
      {:categories (accumulate a.categories line.category line.cents)
       :approvers (accumulate a.approvers by line.cents)})))
(define total-label [entry]
  (let [amount entry.value]
    (str (str entry.key ": ") (if amount.ok (format-money amount.value) "overflow"))))
(define total-view [items]
  (let [totals (reduce add-approved {:categories [] :approvers []} items)]
    [(heading "summary" "Approved amounts")
     (heading "by-category" (str "Category · " (join " / " (map total-label totals.categories))))
     (heading "by-approver" (str "Approver · " (join " / " (map total-label totals.approvers))))
     (button "back" "Back to queue")]))

(signature view (-> Model View))
(define view [model]
  (if (= model.selected "") (queue-view model)
    (if (= model.selected "totals") (total-view model.queue)
      (detail-view (first (filter (find-claim model.selected) model.queue)) model.note))))

(define next-status [s]
  (if (= s "") "review" (if (= s "review") "incomplete"
    (if (= s "incomplete") "rejected" (if (= s "rejected") "approved" "")))))
(define next-category [s]
  (if (= s "") "travel" (if (= s "travel") "meals" "")))

(define review-item [id action note]
  (fn [item]
    (if (if (= item.id id) (= item.status "review") false)
      (let [message (join " " [item.reviewer action note])
            log (if (= item.note "") message (join " / " [item.note message]))
            noted (assoc item :note log)
            rest (filter (fn [who] (not (= who item.reviewer))) item.remaining)
            pending (assoc noted :remaining rest)]
        (if (= action "reject")
          (assoc (assoc (assoc noted :status "rejected") :remaining []) :reasons ["reviewer-rejected"])
          (if (= (count rest) 0) (assoc pending :status "approved")
            (assoc pending :reviewer (first rest)))))
      item)))

(define close-detail [m] (assoc (assoc m :note "") :selected ""))
(define review [m action]
  (let [note (trim m.note)]
    (if (= note "") m
      (let [items (map (review-item m.selected action note) m.queue)]
        (close-detail (assoc (assoc m :queue items) :page 0))))))

(define navigate [m key]
  (if (= key "back") (close-detail m)
    (if (= key "totals") (assoc m :selected key)
      (if (= key "next")
        (let [next (+ m.page 4)] (assoc m :page (if (< next (count (visible m))) next 0)))
        (if (= (count (filter (find-claim key) m.queue)) 1) (assoc m :selected key) m)))))

(signature update (-> Model Event Model))
(define update [model event]
  (if (= event.target "import")
    (load-batch model.today event.value)
    (let [k event.target]
      (if (= k "search") (assoc (assoc model :query event.value) :page 0)
        (if (= k "note") (assoc model :note event.value)
          (if (= k "status") (assoc (assoc model :status (next-status model.status)) :page 0)
            (if (= k "category") (assoc (assoc model :category (next-category model.category)) :page 0)
              (if (if (= k "approve") true (= k "reject")) (review model k)
                (navigate model k)))))))))
