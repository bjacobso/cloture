(import "text.lisp" [format-int parse-int pad-left slice starts-with?])
(export format-money parse-money sum-cents percent)

; Work from the right, keeping the sign separate even for the minimum Int.
(define punctuate [a digit]
  (let [sep (if (= a.n 2) "." (if (= a.n 5) "," ""))]
    {:n (if (= a.n 5) 3 (+ a.n 1)) :out (str digit (str sep a.out))}))
(define unsigned-digits [s neg]
  (if neg (match (slice s 1 (count (text-chars s))) (Some rest) rest None "") s))
(define format-money [cents]
  (let [s (format-int cents) neg (< cents 0)
        digits (unsigned-digits s neg)
        r (reduce punctuate {:n 0 :out ""} (reverse (text-chars (pad-left digits 3 "0"))))]
    (if neg (str "-" r.out) r.out)))

; Accept an optional minus, whole digits with optional thousands groups,
; a decimal point and exactly two cents digits. Validate grouping before
; passing the unpunctuated signed digits to the checked integer parser.
(define invalid {:ok false :value 0})
(define scan-amount [a c]
  (if (not a.ok) a
    (if (= c ",")
      (if (if a.dot true (if a.group (not (= a.n 3)) (if (= a.n 0) true (> a.n 3))))
        (assoc a :ok false)
        (assoc (assoc a :group true) :n 0))
      (if (= c ".")
        (if (if a.dot true (if a.group (not (= a.n 3)) (= a.n 0)))
          (assoc a :ok false)
          (assoc (assoc a :dot true) :n 0))
        (if (if (= c "-") true (= c "+")) (assoc a :ok false)
          (assoc (assoc a :digits (str a.digits c)) :n (+ a.n 1)))))))
(define parse-money [s]
  (let [neg (starts-with? s "-")
        digits (unsigned-digits s neg)
        r (reduce scan-amount {:ok true :group false :dot false :n 0 :digits ""}
                  (text-chars digits))]
    (if (if r.ok (if r.dot (= r.n 2) false) false)
      (match (parse-int (if neg (str "-" r.digits) r.digits))
        (Some n) {:ok true :value n} None invalid) invalid)))

(define add-cents [a n]
  (if (not a.ok) invalid
    (if (if (< n 0) (< a.value (- -9223372036854775808 n))
                    (> a.value (- 9223372036854775807 n)))
      invalid {:ok true :value (+ a.value n)})))
(define sum-cents [xs] (reduce add-cents {:ok true :value 0} xs))

; Whole percentage rates 0..100. Round half cents away from zero.
; Splitting at 100 bounds both products even for the minimum Int.
(define percent [cents rate]
  (if (if (< rate 0) true (> rate 100)) invalid
    (let [q (quot cents 100) r (- cents (* q 100))
          tail (quot (+ (* r rate) (if (< r 0) -50 50)) 100)]
      {:ok true :value (+ (* q rate) tail)})))
