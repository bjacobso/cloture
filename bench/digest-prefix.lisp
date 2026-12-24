; Cost probe for SHA-256 on whole ASCII blocks. Stop after the 64-word
; message schedule, before compression or the final padding block.
(define low [x base] (- x (* base (quot x base))))
(define u32 [x] (low x 4294967296))
(define rotate [x divisor] (+ (quot x divisor) (* (low x divisor) (quot 4294967296 divisor))))
(define xor-three [x y z]
  (let [result (reduce (fn [s bit]
                         (let [sum (+ (quot x bit) (+ (quot y bit) (quot z bit)))]
                           (+ s (* bit (low sum 2)))))
                       0 [1 2 4 8 16 32 64 128 256 512 1024 2048 4096 8192 16384 32768
                          65536 131072 262144 524288 1048576 2097152 4194304 8388608
                          16777216 33554432 67108864 134217728 268435456 536870912 1073741824 2147483648])]
    result))
(define sigma-zero [x] (xor-three (rotate x 128) (rotate x 262144) (quot x 8)))
(define sigma-one [x] (xor-three (rotate x 131072) (rotate x 524288) (quot x 1024)))
(define extend [w i]
  (conj w (u32 (+ (+ (nth w (- i 16)) (sigma-zero (nth w (- i 15))))
                  (+ (nth w (- i 7)) (sigma-one (nth w (- i 2))))))))
(define schedule [words]
  (reduce extend words [16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31
                        32 33 34 35 36 37 38 39 40 41 42 43 44 45 46 47
                        48 49 50 51 52 53 54 55 56 57 58 59 60 61 62 63]))
(define absorb [s c]
  (let [word (+ (* 256 s.word) (scalar-code c))]
    (if (< s.used 3) {:word word :used (+ 1 s.used) :words s.words :last s.last}
      (let [words (conj s.words word)]
        (if (= (count words) 16)
          {:word 0 :used 0 :words [] :last (nth (schedule words) 63)}
          {:word 0 :used 0 :words words :last s.last})))))
(define probe [text]
  (let [result (reduce absorb {:word 0 :used 0 :words [] :last 0} (text-chars text))]
    result.last))
