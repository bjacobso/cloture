(export split join trim index-of slice starts-with? ends-with? upper lower pad-left parse-int format-int)

; Positions count Unicode scalars. Slice intersects [start,end) with the input.
(define slice [s start end]
  (let [r (reduce (fn [a c]
                    {:i (+ a.i 1)
                     :out (if (< a.i start) a.out
                            (if (< a.i end) (str a.out c) a.out))})
                  {:i 0 :out ""} (chars s))]
    r.out))

(define text-at? [xs pattern i]
  (if (< i 0) false
    (if (> (+ i (count pattern)) (count xs)) false
      (>= (reduce (fn [j c]
                    (if (< j 0) -1 (if (= c (nth xs j)) (+ j 1) -1)))
                  i pattern) 0))))

(define starts-with? [s prefix] (text-at? (chars s) (chars prefix) 0))
(define ends-with? [s suffix]
  (let [xs (chars s) p (chars suffix)]
    (text-at? xs p (- (count xs) (count p)))))

(define index-of [s needle]
  (let [xs (chars s) p (chars needle)
        r (reduce (fn [a c]
                    (if (>= a.hit 0) a
                      {:i (+ a.i 1) :hit (if (text-at? xs p a.i) a.i -1)}))
                  {:i 0 :hit (if (= needle "") 0 -1)} xs)]
    r.hit))

; Non-overlapping matches preserve empty fields. Empty separator means scalars.
(define split [s separator]
  (if (= separator "") (chars s)
    (let [xs (chars s) p (chars separator)
          r (reduce (fn [a c]
                      (let [i (+ a.i 1)]
                        (if (< a.i a.resume) (assoc a :i i)
                          (if (text-at? xs p a.i)
                            {:i i :resume (+ a.i (count p)) :field "" :out (conj a.out a.field)}
                            {:i i :resume a.resume :field (str a.field c) :out a.out}))))
                    {:i 0 :resume 0 :field "" :out []} xs)]
      (conj r.out r.field))))

(signature join (-> String (Vector String) String))
(define join [separator fields]
  (let [r (reduce (fn [a s] {:sep separator :out (str (str a.out a.sep) s)})
                  {:sep "" :out ""} fields)]
    r.out))

(define trim [s]
  (let [r (reduce (fn [a c]
                    (if (>= (index-of " \t\r\n" c) 0)
                      (if (= a.out "") a (assoc a :gap (str a.gap c)))
                      {:out (str (str a.out a.gap) c) :gap ""}))
                  {:out "" :gap ""} (chars s))]
    r.out))

; Locale-independent ASCII conversion leaves all other scalars unchanged.
(define text-case [s from to]
  (let [target (chars to)]
    (join "" (map (fn [c] (let [i (index-of from c)] (if (< i 0) c (nth target i))))
                  (chars s)))))
(define upper [s] (text-case s "abcdefghijklmnopqrstuvwxyz" "ABCDEFGHIJKLMNOPQRSTUVWXYZ"))
(define lower [s] (text-case s "ABCDEFGHIJKLMNOPQRSTUVWXYZ" "abcdefghijklmnopqrstuvwxyz"))

; Repeat a nonempty fill, truncating its final repetition to the width.
(define pad-left [s width fill]
  (let [n (count (chars s)) k (count (chars fill))]
    (if (<= width n) s
      (if (= k 0) s
        (if (<= (- width n) k) (str (slice fill 0 (- width n)) s)
          (pad-left s width (str fill fill)))))))

(signature format-int (-> Int String))
(define format-int [n] (str "" n))

; Accumulate negative values so the minimum signed integer is representable.
(define parse-int [s]
  (let [neg (starts-with? s "-")
        signed (if neg true (starts-with? s "+"))
        invalid {:ok false :value 0}
        digits (chars (if signed (slice s 1 (count (chars s))) s))
        r (reduce (fn [a c]
                    (let [d (index-of "0123456789" c)]
                      (if (not a.ok) invalid
                        (if (< d 0) invalid
                          (if (< a.value -922337203685477580) invalid
                            (if (if (= a.value -922337203685477580) (> d (if neg 8 7)) false)
                              invalid {:ok true :value (- (* a.value 10) d)}))))))
                  {:ok (> (count digits) 0) :value 0} digits)]
    (if neg r (assoc r :value (- 0 r.value)))))
