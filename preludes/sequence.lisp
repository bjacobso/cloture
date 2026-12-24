; Eager operations on homogeneous vectors. Argument order follows map/filter.
(export empty? any? every? contains? distinct take drop partition-by-test flat-map frequencies-by group-by sort-by)

(define empty? [xs] (= 0 (count xs)))

(define test-next [pred] (fn [found x] (if found true (pred x))))
(define any? [pred xs]
  (reduce (test-next pred) false xs))

(define every? [pred xs]
  (reduce (fn [ok x] (if ok (pred x) false)) true xs))

(define same-item [x] (fn [item] (= item x)))
(define contains? [xs x]
  (any? (same-item x) xs))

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

; Stable three-way partition. Project each integer key only once.
(define compare-key [op pivot] (fn [p] (op p.key pivot)))
(define project-key [f] (fn [x] {:key (f x) :item x}))
(define pair-item [p] p.item)
(define pair-key [p] p.key)
(define sort-pairs [pairs]
  (if (< (count pairs) 2) pairs
    (let [middle (nth pairs (quot (count pairs) 2)) pivot middle.key
          before (filter (compare-key < pivot) pairs)
          equal (filter (compare-key = pivot) pairs)
          after (filter (compare-key > pivot) pairs)]
      (concat (sort-pairs before) (concat equal (sort-pairs after))))))

(define sort-by [f xs]
  (map pair-item (sort-pairs (map (project-key f) xs))))

; Stable order of first occurrence, with a single projection per input.
(define frequencies-by [f xs]
  (let [keys (map f xs)]
    (map (fn [key] {:key key :count (count (filter (same-item key) keys))})
         (distinct keys))))

(define group-by [f xs]
  (let [pairs (map (project-key f) xs)
        keys (distinct (map pair-key pairs))]
    (map (fn [key]
           {:key key :items (map pair-item (filter (compare-key = key) pairs))})
         keys)))
