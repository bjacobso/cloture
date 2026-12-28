(export property property-seeded gen-int gen-bool gen-text gen-vector gen-unit gen-optional)

; A generator maps an index to a typed value and a diagnostic display.
; Signed integers are ordered by magnitude: 0, 1, -1, 2, -2, ...
(define gen-int [i]
  (let [n (if (= i (* 2 (quot i 2))) (- 0 (quot i 2)) (quot (+ i 1) 2))]
    {:value n :display (str "" n)}))
(define gen-bool [i]
  (let [b (not (= i (* 2 (quot i 2))))] {:value b :display (str "" b)}))
(define gen-unit [i] {:value nil :display "nil"})
(define gen-optional [i]
  (if (= i 0) {:value None :display "None"}
    {:value (Some i) :display (str "Some " i)}))
(define gen-text [i]
  (let [s (if (= i 0) "" (if (= i 1) "π" (str "x" i)))]
    {:value s :display s}))
(define gen-vector [i]
  (let [a (quot i 32) b (- i (* a 32))]
    (if (= i 0) {:value [] :display "[]"}
      (if (= a 0) {:value [b] :display (str (str "[" b) "]")}
        {:value [a b] :display (str (str (str (str "[" a) " ") b) "]")}))))

; Balanced search keeps the interpreter's recursion guard independent of
; the trial count. 919 is coprime to 1000, so every index occurs once.
(define order [seed i]
  (let [x (+ seed (* 919 i))] (- x (* 1000 (quot x 1000)))))
(signature search (-> (-> Int Bool) Int Int Int Int))
(define search [law seed lo hi]
  (if (= lo hi) -1
    (if (= (+ lo 1) hi)
      (let [i (if (= seed -1) lo (order seed lo))]
        (if (law i) -1 i))
      (let [mid (quot (+ lo hi) 2) left (search law seed lo mid)]
        (if (= left -1) (search law seed mid hi) left)))))

(define run-property [title site seed law describe]
  (let [start (- seed (* 1000 (quot seed 1000)))
        first-bad (search law (if (< start 0) (+ 1000 start) start) 0 1000)
        passed (= first-bad -1)
        label (str "seed " seed)
        report (if passed (str label ": 1000 draws")
          (let [smaller (search law -1 0 first-bad)
                i (if (= smaller -1) first-bad smaller)]
            (str (str (str (str (str label ", first index ") first-bad) ", minimum index ") i)
                 (describe i))))]
    [{:name title :site site :passed passed :expected (str label ": 1000 draws")
      :actual report :reference ""}]))

; Build the predicate and a separate witness printer from the same slots.
(define-for-syntax bind-draw [xs i body printing index]
  (if (= i (count xs)) (if printing `"" body)
    (let [key (nth xs i) gen (nth xs (+ i 1))
          next `(let [x (+ (* 37 ~index) 1)] (- x (* 1000 (quot x 1000))))
          rest (bind-draw xs (+ i 2) body printing next)]
      (if printing
        `(str (str " " (get (~gen ~index) :display)) ~rest)
        (let [bindings `[~key (get (~gen ~index) :value)]]
          `(let ~bindings ~rest))))))
(define-for-syntax make-law [bindings body printing]
  (let [xs (syntax-children bindings) n (count xs)]
    (if (if (= (syntax-kind bindings) "vector") (if (> n 0) (= n (* 2 (quot n 2))) false) false)
      (let [params `[draw]]
        `(fn ~params ~(bind-draw xs 0 body printing (first (syntax-children params)))))
      (syntax-error bindings "expected [name generator ...]"))))
(macro (property-seeded seed title bindings expr)
  `(run-property ~title ~(syntax-site) ~seed
    ~(compute (make-law (syntax bindings) (syntax expr) false))
    ~(compute (make-law (syntax bindings) (syntax expr) true))))
(macro (property title bindings expr)
  `(run-property ~title ~(syntax-site) 42
    ~(compute (make-law (syntax bindings) (syntax expr) false))
    ~(compute (make-law (syntax bindings) (syntax expr) true))))
