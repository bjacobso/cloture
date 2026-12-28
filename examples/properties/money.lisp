(import "../../preludes/property.lisp" [property gen-int])
(import "../../preludes/test.lisp" [suite])
(import "../../preludes/money.lisp" [sum-cents percent])
(suite "money laws"
  (property "zero identity" [x gen-int]
    (let [r (sum-cents [x 0])] (if r.ok (= r.value x) false)))
  (property "inverse" [x gen-int]
    (let [r (sum-cents [x (- 0 x)])] (if r.ok (= r.value 0) false)))
  (property "whole" [x gen-int]
    (let [r (percent x 100)] (if r.ok (= r.value x) false))))
