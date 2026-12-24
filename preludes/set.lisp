; A set is a vector with no duplicates. Union keeps first occurrence order.
(export set-has? set-add set-union)
(define has-item [x] (fn [found item] (if found true (= item x))))
(define set-has? [xs x] (reduce (has-item x) false xs))
(define set-add [xs x] (if (set-has? xs x) xs (conj xs x)))
(define set-union [left right] (reduce set-add left right))
