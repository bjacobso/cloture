; Positions count Unicode scalars. Search and split use literal separators.
(export split join trim index-of slice starts-with? ends-with? upper lower pad-left parse-int format-int)

(signature join (-> String (Vector String) String))
(define join [sep parts]
  (let [result (reduce (fn [acc part]
                         {:out (str (str acc.out acc.next) part) :next sep})
                       {:out "" :next ""} parts)]
    result.out))

; Compare only the candidate window. The empty pattern matches at the end.
(define window? [xs pattern pos]
  (if (< pos 0) false
    (if (> (+ pos (count pattern)) (count xs)) false
      (let [end (reduce (fn [i c]
                          (if (< i 0) -1 (if (= (nth xs i) c) (+ i 1) -1)))
                        pos pattern)]
        (>= end 0)))))

(define starts-with? [s prefix] (window? (text-chars s) (text-chars prefix) 0))
(define ends-with? [s suffix]
  (let [xs (text-chars s) ys (text-chars suffix)]
    (window? xs ys (- (count xs) (count ys)))))

(define locate [xs ys]
  (if (= 0 (count ys)) 0
    (let [r (reduce (fn [a c]
                      (if (>= a.hit 0) a
                        {:i (+ a.i 1) :hit (if (window? xs ys a.i) a.i -1)}))
                    {:i 0 :hit -1} xs)]
      r.hit)))
(define index-of [s part] (locate (text-chars s) (text-chars part)))

; Half-open interval; invalid bounds are distinguishable from empty slices.
(define slice [s lo hi]
  (let [xs (text-chars s)]
    (if (if (< lo 0) true (if (> hi (count xs)) true (> lo hi))) None
      (let [r (reduce (fn [a c]
                        {:i (+ a.i 1)
                         :out (if (< a.i lo) a.out (if (< a.i hi) (str a.out c) a.out))})
                      {:i 0 :out ""} xs)]
        (Some r.out)))))

(define split [s sep]
  (let [xs (text-chars s) ys (text-chars sep) width (count ys)]
    (if (= width 0) xs
      (let [r (reduce (fn [a c]
                        (let [next (+ a.i 1)]
                          (if (< a.i a.resume) (assoc a :i next)
                            (if (window? xs ys a.i)
                              {:i next :resume (+ a.i width) :parts (conj a.parts a.word) :word ""}
                              {:i next :resume a.resume :parts a.parts :word (str a.word c)}))))
                      {:i 0 :resume 0 :parts [] :word ""} xs)]
        (conj r.parts r.word)))))

(define space? [c] (if (= c " ") true (if (= c "\t") true (if (= c "\r") true (= c "\n")))))
(define trim [s]
  (let [r (reduce (fn [a c]
                    (if (space? c)
                      (if (= a.out "") a (assoc a :pending (str a.pending c)))
                      {:out (str (str a.out a.pending) c) :pending ""}))
                  {:out "" :pending ""} (text-chars s))]
    r.out))

; ASCII case mapping preserves every other scalar.
(define small (text-chars "abcdefghijklmnopqrstuvwxyz"))
(define caps (text-chars "ABCDEFGHIJKLMNOPQRSTUVWXYZ"))
(define translate [s from to]
  (join "" (map (fn [c] (let [i (locate from [c])] (if (< i 0) c (nth to i)))) (text-chars s))))
(define upper [s] (translate s small caps))
(define lower [s] (translate s caps small))

; Double the padding block until another doubling would overshoot.
(define padding [n block width]
  (if (> width (- n width)) {:size width :out block}
    (let [larger (padding n (str block block) (+ width width))]
      (if (< (- n larger.size) width) larger
        {:size (+ larger.size width) :out (str larger.out block)}))))
(define pad-left [s width fill]
  (let [size (count (text-chars s))]
    (if (<= width size) s
      (if (= (count (text-chars fill)) 1)
        (let [prefix (padding (- width size) fill 1)] (str prefix.out s)) s))))

(signature format-int (-> Int String))
(define format-int [n] (str "" n))

; Accumulate below zero to represent Int's asymmetric minimum exactly.
(define digits (text-chars "0123456789"))
(define parse-int [s]
  (let [xs (text-chars s)
        sign (if (= (count xs) 0) "" (first xs))
        neg (= sign "-")
        signed (if neg true (= sign "+"))
        last-digit (if neg 8 7)
        r (reduce (fn [a c]
                    (if a.skip (assoc a :skip false)
                      (let [d (locate digits [c])
                            bad (if (< d 0) true
                                  (if (< a.n -922337203685477580) true
                                    (if (= a.n -922337203685477580) (> d last-digit) false)))]
                        (if bad (assoc a :ok false)
                          (assoc a :n (- (* a.n 10) d))))))
                  {:skip signed :n 0 :ok (> (count xs) (if signed 1 0))} xs)]
    (if r.ok (Some (if neg r.n (- 0 r.n))) None)))
