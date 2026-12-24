; Same host and prelude, different model and handler.
(signature init (-> Bool))
(define init [] false)

(signature view (-> Bool View))
(define view [enabled]
  [(toggle "mode" "Reading lamp" enabled)
   (heading "status" (if enabled "Light on" "Light off"))])

(signature update (-> Bool Event Bool))
(define update [enabled event]
  (if (= event.target "mode") (if enabled false true) enabled))
