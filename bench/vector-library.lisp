; Divide the index range to keep stack depth logarithmic.
(define fold-range [f seed xs lo hi]
  (if (= lo hi) seed
    (if (= (+ lo 1) hi)
      (f seed (nth xs lo))
      (let [mid (quot (+ lo hi) 2)
            left (fold-range f seed xs lo mid)]
        (fold-range f left xs mid hi)))))

(define reduce [f seed xs]
  (fold-range f seed xs 0 (count xs)))

(define map [f xs]
  (reduce (fn [out x] (conj out (f x))) [] xs))

(define filter [pred xs]
  (reduce (fn [out x] (if (pred x) (conj out x) out)) [] xs))
