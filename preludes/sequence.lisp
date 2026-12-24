; Eager operations on homogeneous vectors. Argument order follows map/filter.
(export empty? any? every? contains? distinct take drop partition-by-test flat-map frequencies-by group-by)

(define empty? [xs] (= 0 (count xs)))

(define any? [pred xs]
  (reduce (fn [found x] (if found true (pred x))) false xs))

(define every? [pred xs]
  (reduce (fn [ok x] (if ok (pred x) false)) true xs))

(define contains? [xs x]
  (any? (fn [item] (= item x)) xs))

(define distinct [xs]
  (reduce (fn [out x] (if (contains? out x) out (conj out x))) [] xs))

(define take [n xs]
  (reduce (fn [out x] (if (< (count out) n) (conj out x) out)) [] xs))

(define drop [n xs]
  (if (<= n 0) xs
    (reverse (take (- (count xs) n) (reverse xs)))))

(define partition-by-test [pred xs]
  (reduce (fn [out x]
            (if (pred x)
              (assoc out :yes (conj out.yes x))
              (assoc out :no (conj out.no x))))
          {:yes [] :no []} xs))

(define flat-map [f xs]
  (reduce (fn [out x] (concat out (f x))) [] xs))

; Stable order of first occurrence, with a single projection per input.
(define frequencies-by [f xs]
  (let [keys (map f xs)]
    (map (fn [key] {:key key :count (count (filter (fn [x] (= key x)) keys))})
         (distinct keys))))

(define group-by [f xs]
  (let [pairs (map (fn [x] {:key (f x) :item x}) xs)
        keys (distinct (map (fn [pair] pair.key) pairs))]
    (map (fn [key]
           {:key key :items (map (fn [p] p.item)
                             (filter (fn [p] (= key p.key)) pairs))})
         keys)))
