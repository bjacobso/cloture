; Object entries retain insertion order. Number tokens retain their spelling,
; including integers too large to fit the machine Int.
(export Json JNull JBool JNumber JString JArray JObject JsonStep Key Index json-at json-update
  json-print json-canonical json-indented)
(type Json (Tagged JNull (JBool Bool) (JNumber String) (JString String)
  (JArray (Vector Json)) (JObject (Vector {:key String :value Json}))))
(type JsonStep (Tagged (Key String) (Index Int)))

(signature child-at (-> Json JsonStep (Optional Json)))
(define child-at [v step]
  (match step
    (Key name)
      (match v
        (JObject fields)
          (reduce (fn [result entry]
                    (if (= entry.key name) (Some entry.value) result)) None fields)
        _ None)
    (Index i)
      (match v
        (JArray xs) (if (< i 0) None (if (< i (count xs)) (Some (nth xs i)) None))
        _ None)))

(signature json-at (-> Json (Vector JsonStep) (Optional Json)))
(define json-at [root path]
  (reduce (fn [parent step] (match parent None None (Some v) (child-at v step)))
          (Some root) path))

; Only replace existing members. Build a new spine after the full path succeeds.
(signature replace-child (-> Json JsonStep Json Json))
(define replace-child [v step value]
  (match step
    (Key name)
      (match v
        (JObject fields)
          (JObject (map (fn [entry] (if (= entry.key name) (assoc entry :value value) entry)) fields))
        _ v)
    (Index i)
      (match v
        (JArray xs)
          (let [result (reduce (fn [s item]
                          {:i (+ s.i 1) :out (conj s.out (if (= i s.i) value item))})
                        {:i 0 :out []} xs)]
            (JArray result.out))
        _ v)))

(signature update-at (-> Json (Vector JsonStep) Int Json (Optional Json)))
(define update-at [v path pos value]
  (if (= pos (count path)) (Some value)
    (let [step (nth path pos)]
      (match (child-at v step)
        None None
        (Some child)
          (match (update-at child path (+ pos 1) value)
            None None
            (Some replacement) (Some (replace-child v step replacement)))))))
(define json-update [root path value] (update-at root path 0 value))

; Compare scalars without normalization. A negative cursor records the
; first unequal pair, otherwise it counts the common prefix.
(define key-before [left right]
  (let [ys (text-chars right)
        end (reduce (fn [i c]
                      (if (< i 0) i
                        (if (= i (count ys)) -2
                          (let [d (nth ys i)]
                            (if (= c d) (+ i 1)
                              (if (< (scalar-code c) (scalar-code d)) -1 -2))))))
                    0 (text-chars left))]
    (if (< end 0) (= end -1) (< end (count ys)))))

(signature insert-field (-> (Vector {:key String :value Json}) {:key String :value Json}
                            (Vector {:key String :value Json})))
(define insert-field [fields entry]
  (let [r (reduce (fn [s field]
                    (if (if s.done false (key-before entry.key field.key))
                      {:done true :out (conj (conj s.out entry) field)}
                      (assoc s :out (conj s.out field))))
                  {:done false :out []} fields)]
    (if r.done r.out (conj r.out entry))))

(define escape-char [c]
  (let [n (scalar-code c)]
    (if (= n 34) "\\\""
    (if (= n 92) "\\\\"
    (if (= n 8) "\\b"
    (if (= n 9) "\\t"
    (if (= n 10) "\\n"
    (if (= n 12) "\\f"
    (if (= n 13) "\\r"
    (if (< n 32)
      (let [hi (quot n 16) lo (- n (* hi 16))]
        (str (str "\\u00" (scalar-text (+ 48 hi))) (nth (text-chars "0123456789abcdef") lo)))
      c))))))))))
(define quoted-string [s]
  (str (reduce (fn [out c] (str out (escape-char c))) "\"" (text-chars s)) "\""))

(signature surround (-> String String String String (Vector String) String))
(define surround [open close pad next parts]
  (if (= (count parts) 0) (str open close)
    (let [r (reduce (fn [s part]
                      {:out (str (str s.out s.sep) part) :sep (str "," next)})
                    {:out open :sep next} parts)]
      (str (str r.out pad) close))))

; pad is empty for compact output, otherwise LF plus the current indent.
(signature render-json (-> Json Bool String String))
(define render-json [v sorted pad]
  (let [next (if (= pad "") "" (str pad "  "))]
    (match v
      JNull "null"
      (JBool b) (if b "true" "false")
      (JNumber token) token
      (JString s) (quoted-string s)
      (JArray xs)
        (surround "[" "]" pad next (map (fn [x] (render-json x sorted next)) xs))
      (JObject fields)
        (let [ordered (if sorted (reduce insert-field [] fields) fields)
              colon (if (= pad "") ":" ": ")]
          (surround "{" "}" pad next
            (map (fn [entry]
                   (str (str (quoted-string entry.key) colon)
                        (render-json entry.value sorted next))) ordered))))))
(define json-print [v] (render-json v false ""))
(define json-canonical [v] (render-json v true ""))
(define json-indented [v] (render-json v true "\n"))
