(import "text.lisp" [format-int pad-left])
(export parse-day format-day valid-day? days-between day-of-week)

; Proleptic Gregorian years 0001..9999. Day zero is 1970-01-01.
; March-based 400-year cycles, after Howard Hinnant's civil date algorithms:
; https://howardhinnant.github.io/date_algorithms.html
(define valid-day? [n] (if (< n -719162) false (<= n 2932896)))
(define day-number [year month day]
  (let [y (if (< month 3) (- year 1) year)
        m (if (< month 3) (+ month 9) (- month 3))
        leaps (+ (- (quot y 4) (quot y 100)) (quot y 400))
        offset (quot (+ (* 153 m) 2) 5)]
    (- (+ (+ (* y 365) leaps) (+ offset day)) 719469)))

(define two [n] (if (< n 10) (str "0" n) (format-int n)))
(define format-day [n]
  (if (not (valid-day? n)) ""
    (let [z (+ n 719468) era (quot z 146097) d (- z (* era 146097))
          y (quot (- (+ (- d (quot d 1460)) (quot d 36524)) (quot d 146096)) 365)
          doy (- d (- (+ (* y 365) (quot y 4)) (quot y 100)))
          m (quot (+ (* 5 doy) 2) 153)
          day (+ 1 (- doy (quot (+ (* 153 m) 2) 5)))
          month (if (< m 10) (+ m 3) (- m 9))
          year (+ (+ (* era 400) y) (if (< month 3) 1 0))
          yyyy (if (< year 1000) (pad-left (format-int year) 4 "0") (format-int year))]
      (str (str yyyy (str "-" (two month))) (str "-" (two day))))))

; A bad digit makes its entire two-digit field negative.
(define digit [c]
  (if (= c "0") 0 (if (= c "1") 1 (if (= c "2") 2 (if (= c "3") 3
    (if (= c "4") 4 (if (= c "5") 5 (if (= c "6") 6 (if (= c "7") 7
      (if (= c "8") 8 (if (= c "9") 9 -100)))))))))))
(define pair [xs i] (+ (* 10 (digit (nth xs i))) (digit (nth xs (+ i 1)))))
(define invalid-date {:ok false :value 0})
(define parse-day [s]
  (let [xs (text-chars s)]
    (if (not (= (count xs) 10)) invalid-date
      (let [y (+ (* 100 (pair xs 0)) (pair xs 2))
            n (day-number y (pair xs 5) (pair xs 8))]
        ; Canonical spelling checks separators, month lengths and leap years.
        (if (= (format-day n) s) {:ok true :value n} invalid-date)))))

(define days-between [start end]
  (if (if (valid-day? start) (valid-day? end) false)
    {:ok true :value (- end start)} invalid-date))

; ISO Monday = 1 through Sunday = 7. Invalid day numbers return zero.
(define day-of-week [n]
  (if (valid-day? n)
    (let [d (+ n 719162)] (+ 1 (- d (* 7 (quot d 7)))))
    0))
