(import "../preludes/sequence.lisp"
  [empty? any? every? contains? distinct take drop partition-by-test flat-map frequencies-by group-by])

(define xs [1 3 4 2])
(define small? [x] (< x 3))
(define twice [x] [x x])

[(empty? (take 0 xs))
 (any? small? xs)
 (every? small? (take 1 xs))
 (contains? xs 4)
 (= (distinct (flat-map twice xs)) xs)
 (= (take 99 xs) xs)
 (= (drop 2 xs) [4 2])
 (= (drop -1 xs) xs)
 (empty? (drop 99 xs))
 (= (partition-by-test small? xs) {:yes [1 2] :no [3 4]})
 (= (frequencies-by small? xs) [{:key true :count 2} {:key false :count 2}])
 (= (group-by small? xs) [{:key true :items [1 2]} {:key false :items [3 4]}])]
