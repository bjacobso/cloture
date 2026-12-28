(import "../../preludes/property.lisp" [property property-seeded gen-int gen-bool gen-text gen-unit gen-vector gen-optional])
(import "../../preludes/test.lisp" [suite])
(type Point {:x Int :y Int})
(signature point (-> Int {:value Point :display String}))
(define point [i]
  (let [x (get (gen-int i) :value)]
    {:value {:x x :y (- 0 x)} :display (str (str (str "x=" x) ",y=") (- 0 x))}))
(suite "data"
  (property-seeded 73 "point" [p point] (= (+ (get p :x) (get p :y)) 0))
  (property "scalar" [b gen-bool s gen-text]
    (= (text-concat (text-chars (if b s ""))) (if b s "")))
  (property "vector" [xs gen-vector] (= (reverse (reverse xs)) xs))
  (property "optional" [x gen-optional] (match x (Some n) (> n 0) None true))
  (property "unit" [v gen-unit] (= v nil)))
