(define point [x y] {:x x :y y})
(define shift [p dx]
  (point (+ (get p :x) dx) (get p :y)))

(let [start (point 2 3)
      end (shift start 40)]
  {:start start :end end :moved (not (= start end))})
