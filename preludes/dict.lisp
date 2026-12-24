; Dictionaries are vectors of unique key/value records in insertion order.
(export dict-get dict-put dict-remove dict-keys dict-merge-with dict-has?)

; Construct callbacks outside the frame that holds the entire dictionary.
(define lookup-key [k] (fn [v entry] (if (= entry.key k) entry.value v)))
(define dict-get [d k fallback] (reduce (lookup-key k) fallback d))

(define has-key [k] (fn [found entry] (if found true (= entry.key k))))
(define dict-has? [d k] (reduce (has-key k) false d))

(define replace-key [pair] (fn [entry] (if (= entry.key pair.key) pair entry)))
(define dict-put [d k v]
  (let [pair {:key k :value v}]
    (if (dict-has? d k)
      (map (replace-key pair) d)
      (conj d pair))))

(define other-key [k] (fn [entry] (not (= entry.key k))))
(define dict-remove [d k] (filter (other-key k) d))
(define entry-key [entry] entry.key)
(define dict-keys [d] (map entry-key d))

(define merge-entry [combine]
  (fn [d entry]
    (let [k entry.key v entry.value]
      (if (dict-has? d k)
        (dict-put d k (combine (dict-get d k v) v))
        (conj d entry)))))
(define dict-merge-with [combine left right]
  (reduce (merge-entry combine) left right))
