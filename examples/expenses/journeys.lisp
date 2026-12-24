; One isolated submission per journey. Day 20000 is 2024-10-04.
(import "../../preludes/journeys.lisp" [journey])
(export cases)

(define meal {:person "ada" :category "meals" :day 20000
              :cents 1800 :receipt false :project "open"})
(define ride (assoc meal :category "travel"))
(define result [decision reasons route]
  {:decision decision :reasons reasons :route route})
(define submit [title line prior expected]
  (journey title {:day 20000 :prior prior :lines [line] :raw ""} expected))

(define cases
  [(submit "small meal" meal 0 (result "approved" [] []))
   (submit "receipt just below threshold" (assoc meal :cents 2499) 0
     (result "approved" [] []))
   (submit "receipt required at threshold" (assoc meal :cents 2500) 0
     (result "incomplete" ["missing-receipt"] []))
   (submit "threshold with receipt" (assoc (assoc meal :cents 2500) :receipt true) 0
     (result "approved" [] []))
   (submit "exact meal limit" (assoc (assoc meal :cents 5000) :receipt true) 0
     (result "approved" [] []))
   (submit "meal one cent over" (assoc (assoc meal :cents 5001) :receipt true) 0
     (result "rejected" ["line-limit"] []))
   (submit "exact monthly cap" meal 18200 (result "approved" [] []))
   (submit "monthly cap one cent over" meal 18201
     (result "rejected" ["monthly-cap"] []))
   (submit "project not supplied" (assoc meal :project "") 0
     (result "incomplete" ["missing-project"] []))
   (submit "project closed" (assoc meal :project "closed") 0
     (result "rejected" ["closed-project"] []))
   (submit "category outside policy" (assoc meal :category "gifts") 0
     (result "rejected" ["unknown-category"] []))
   (submit "unknown claimant" (assoc meal :person "stranger") 0
     (result "rejected" ["unknown-person"] []))
   (submit "future expense" (assoc meal :day 20001) 0
     (result "rejected" ["future-day"] []))
   (submit "zero charge" (assoc meal :cents 0) 0
     (result "rejected" ["nonpositive"] []))
   (submit "negative charge" (assoc meal :cents -1) 0
     (result "rejected" ["nonpositive"] []))
   (submit "all applicable reasons" (assoc (assoc meal :cents 5100) :project "closed") 16000
     (result "rejected" ["closed-project" "line-limit" "monthly-cap" "missing-receipt"] []))
   (submit "travel needs two managers" ride 0
     (result "review" [] ["bea" "cy"]))
   (submit "travel needs one manager" (assoc ride :person "bea") 0
     (result "review" [] ["cy"]))
   (submit "missing receipt stops routing" (assoc ride :cents 10000) 0
     (result "incomplete" ["missing-receipt"] []))
   (journey "foreign amount is not silently converted"
     {:day 20000 :prior 0 :lines [] :raw "ada,meals,2024-10-04,\"€1.234,50\",yes,open"}
     (result "invalid" ["invalid-amount"] []))
   (journey "empty batch" {:day 20000 :prior 0 :lines [] :raw ""}
     (result "empty" [] []))])
cases
