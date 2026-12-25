(import "unicode-tables.lisp" [lower-page context-page])
(export unicode-lower)

(define page-entry [page n]
  (if (= page "") "." (nth (text-chars page) (- n (* 128 (quot n 128))))))
(define lower-char [c]
  (let [n (scalar-code c)]
    (if (< n 128)
      (if (< n 65) c (if (> n 90) c (scalar-text (+ n 32))))
      (if (= n 304) "i̇"
        (let [mapped (page-entry (lower-page (quot n 128)) n)]
          (if (= mapped ".") c mapped))))))

; Final_Sigma ignores case-ignorable scalars on both sides. Defer the
; sigma and its suffix until the next significant scalar or end of input.
(type Context {:out String :before Bool :pending Bool :suffix String})
(signature flush (-> Context Bool String))
(define flush [s following]
  (if s.pending (str (str s.out (if following "σ" "ς")) s.suffix) s.out))
(signature advance (-> Context String Context))
(define advance [s c]
  (let [n (scalar-code c) kind (page-entry (context-page (quot n 128)) n)]
    (if (= kind "i")
      (if s.pending (assoc s :suffix (str s.suffix (lower-char c)))
        (assoc s :out (str s.out (lower-char c))))
      (let [cased (= kind "c") out (flush s cased)
            wait (if s.before (= c "Σ") false)]
        {:out (if wait out (str out (lower-char c)))
         :before cased :pending wait :suffix ""}))))
(define unicode-lower [text]
  (let [xs (text-chars text)]
    (if (reduce (fn [found c] (if found true (= c "Σ"))) false xs)
      (flush (reduce advance {:out "" :before false :pending false :suffix ""} xs) false)
      (reduce (fn [out c] (str out (lower-char c))) "" xs))))
