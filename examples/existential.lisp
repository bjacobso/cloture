(type Packed (Tagged (Pack a (-> a Int) :returns Packed)))
(define measure [p] (match p (Pack value size) (size value)))
(map measure [(Pack 42 (fn [n] (+ n 1))) (Pack [true false] count)])
