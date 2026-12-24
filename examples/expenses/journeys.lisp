(import "../../preludes/journeys.lisp" [journey])

; One independent submission per journey. The supplied day is 100.
(define line [person category cents day receipt]
  {:person person :category category :cents cents :day day :receipt receipt})
(define batch [prior lines raw]
  {:today 100 :prior prior :lines lines :raw raw})
(define outcome [decision reasons approver]
  {:decision decision :reasons reasons :approver approver})
(define claim [title prior item expected]
  (journey title (batch prior [item] "") expected))

(define approved (outcome "approved" [] ""))
(define cases
  [(claim "team lunch" 0 (line "ana" "meal" 1450 99 "no") approved)
   (claim "just below receipt threshold" 0 (line "ana" "meal" 1999 100 "no") approved)
   (claim "receipt threshold inclusive" 0 (line "ana" "meal" 2000 99 "no")
     (outcome "rejected" ["receipt-required"] ""))
   (claim "receipt fact missing" 0 (line "ana" "meal" 2000 99 "unknown")
     (outcome "missing" ["receipt-unknown"] ""))
   (claim "irrelevant fact missing" 0 (line "ana" "meal" 100 99 "unknown") approved)
   (claim "exact line limit" 0 (line "ana" "meal" 5000 99 "yes") approved)
   (claim "one cent over line limit" 0 (line "ana" "meal" 5001 99 "yes")
     (outcome "rejected" ["line-limit"] ""))
   (claim "exact monthly cap" 9500 (line "ana" "meal" 500 99 "no") approved)
   (claim "one cent over monthly cap" 9501 (line "ana" "meal" 500 99 "no")
     (outcome "rejected" ["monthly-cap"] ""))
   (claim "all policy violations" 9500 (line "ana" "meal" 5100 99 "no")
     (outcome "rejected" ["line-limit" "receipt-required" "monthly-cap"] ""))
   (claim "future purchase" 0 (line "ana" "meal" 200 101 "no")
     (outcome "rejected" ["future-day"] ""))
   (claim "zero amount" 0 (line "ana" "meal" 0 99 "no")
     (outcome "rejected" ["nonpositive"] ""))
   (claim "refund" 0 (line "ana" "meal" -1 99 "no")
     (outcome "rejected" ["nonpositive"] ""))
   (claim "unknown category" 0 (line "ana" "gift" 100 99 "no")
     (outcome "rejected" ["unknown-category"] ""))
   (claim "unknown claimant" 0 (line "visitor" "meal" 100 99 "no")
     (outcome "rejected" ["unknown-person"] ""))
   (claim "two managers to director" 0 (line "ana" "travel" 15000 99 "yes")
     (outcome "review" [] "lee"))
   (claim "direct report to director" 0 (line "sam" "travel" 15000 99 "yes")
     (outcome "review" [] "lee"))
   (claim "no self approval" 0 (line "lee" "travel" 15000 99 "yes")
     (outcome "missing" ["no-approver"] ""))
   (journey "unsupported amount notation" (batch 0 [] "ana;meal;€12,50;2026-01-01;yes")
     (outcome "invalid" ["invalid-amount"] ""))
   (journey "empty batch" (batch 0 [] "") (outcome "empty" [] ""))])
cases
