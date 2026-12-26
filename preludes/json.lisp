; Object entries retain insertion order. Number tokens retain their spelling,
; including integers too large to fit the machine Int.
(export Json JNull JBool JNumber JString JArray JObject JsonStep Key Index json-at json-update
  json-print json-canonical json-indented JsonResult JsonOk JsonError json-parse)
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

; Stable partitions keep equal keys in input order. Bound recursion on
; adversarial pivot orders and leave small objects on the insertion path.
(signature earlier (-> String (-> {:key String :value Json} Bool)))
(define earlier [pivot] (fn [f] (key-before f.key pivot)))
(signature equal-key (-> String (-> {:key String :value Json} Bool)))
(define equal-key [pivot] (fn [f] (= f.key pivot)))
(signature later (-> String (-> {:key String :value Json} Bool)))
(define later [pivot] (fn [f] (key-before pivot f.key)))
(signature order-fields (-> (Vector {:key String :value Json}) Int (Vector {:key String :value Json})))
(define order-fields [fields depth]
  (if (if (< (count fields) 8) true (= depth 0))
    (reduce insert-field [] fields)
    (let [middle (nth fields (quot (count fields) 2))
          pivot middle.key
          left (order-fields (filter (earlier pivot) fields) (- depth 1))
          same (filter (equal-key pivot) fields)
          right (order-fields (filter (later pivot) fields) (- depth 1))]
      (concat left (concat same right)))))

(define escape-char [c]
  (let [n (scalar-code c)]
    (if (>= n 32)
      (if (= n 34) "\\\"" (if (= n 92) "\\\\" c))
    (if (= n 8) "\\b"
    (if (= n 9) "\\t"
    (if (= n 10) "\\n"
    (if (= n 12) "\\f"
    (if (= n 13) "\\r"
      (let [hi (quot n 16) lo (- n (* hi 16))]
        (str (str "\\u00" (scalar-text (+ 48 hi))) (nth (text-chars "0123456789abcdef") lo)))))))))))
(define quoted-string [s]
  (str "\"" (str (text-concat (map escape-char (text-chars s))) "\"")))

(signature append-part (-> String (-> {:out String :sep String} String {:out String :sep String})))
(define append-part [separator]
  (fn [s part] {:out (str (str s.out s.sep) part) :sep separator}))
(signature surround (-> String String String String (Vector String) String))
(define surround [open close pad next parts]
  (if (= (count parts) 0) (str open close)
    (let [r (reduce (append-part (str "," next)) {:out open :sep next} parts)]
      (str (str r.out pad) close))))

; Keep the containing collection out of each callback's captured frame.
(signature render-member (-> (-> Json Bool String String) Bool String String (-> {:key String :value Json} String)))
(define render-member [render sorted next colon]
  (fn [entry] (str (str (quoted-string entry.key) colon) (render entry.value sorted next))))
(signature render-element (-> (-> Json Bool String String) Bool String (-> Json String)))
(define render-element [render sorted next]
  (fn [x] (render x sorted next)))

; pad is empty for compact output, otherwise LF plus the current indent.
(define indent [pad] (if (= pad "") "" (str pad "  ")))
; Compute padding and ordering before the recursive callback. Keeping
; these bindings outside its call chain saves frames at every level.
(signature render-json (-> Json Bool String String))
(define render-json [v sorted pad]
  (match v
    JNull "null"
    (JBool b) (if b "true" "false")
    (JNumber token) token
    (JString s) (quoted-string s)
    (JArray xs)
      (surround "[" "]" pad (indent pad) (map (render-element render-json sorted (indent pad)) xs))
    (JObject fields)
      (surround "{" "}" pad (indent pad)
        (map (render-member render-json sorted (indent pad) (if (= pad "") ":" ": "))
             (if sorted (order-fields fields 12) fields)))))
(define json-print [v] (render-json v false ""))
(define json-canonical [v] (render-json v true ""))
(define json-indented [v] (render-json v true "\n"))

; The cursor is a scalar offset. Convert it to a line and column only on failure.
(type JsonResult (Tagged (JsonOk Json) (JsonError Int Int String)))
(type Chars (Vector String))
(type Parsed {:value Json :next Int :error String})
(type Token {:text String :next Int :error String})
(signature accept (-> Json Int Parsed))
(define accept [v i] {:value v :next i :error ""})
(signature reject-json (-> Int String Parsed))
(define reject-json [i reason] {:value (JNull) :next i :error reason})
(signature peek-char (-> Chars Int String))
(define peek-char [xs i] (if (< i (count xs)) (nth xs i) ""))
(define whitespace [c]
  (if (= c " ") true (if (= c "\t") true (if (= c "\n") true (= c "\r")))))
(define between [n lo hi] (if (< n lo) false (<= n hi)))
(define hex-value [c]
  (let [n (scalar-code c)]
    (if (between n 48 57) (- n 48)
      (if (between n 65 70) (- n 55)
        (if (between n 97 102) (- n 87) -1)))))

; A negative result encodes the first invalid digit as -(offset+1).
(signature hex-four (-> Chars Int Int Int Int))
(define hex-four [xs i left n]
  (if (= left 0) n
    (let [digit (hex-value (peek-char xs i))]
      (if (< digit 0) (- -1 i)
        (hex-four xs (+ i 1) (- left 1) (+ (* n 16) digit))))))
(signature token (-> String Int Token))
(define token [text i] {:text text :next i :error ""})
(signature bad-token (-> Int String Token))
(define bad-token [i error] {:text "" :next i :error error})
(define unicode-escape [xs i]
  (let [n (hex-four xs i 4 0) end (+ i 4)]
    (if (< n 0) (bad-token (- -1 n) "expected hex digit")
      (if (between n 56320 57343) (bad-token i "unexpected low surrogate")
        (if (between n 55296 56319)
          (if (not (= (peek-char xs end) "\\")) (bad-token end "expected low surrogate")
            (if (not (= (peek-char xs (+ end 1)) "u")) (bad-token (+ end 1) "expected u")
              (let [low (hex-four xs (+ end 2) 4 0)]
                (if (< low 0) (bad-token (- -1 low) "expected hex digit")
                  (if (between low 56320 57343)
                    (token (scalar-text (+ 65536 (+ (* 1024 (- n 55296)) (- low 56320)))) (+ end 6))
                    (bad-token (+ end 2) "expected low surrogate"))))))
          (token (scalar-text n) end))))))
(define escape-token [xs i]
  (let [c (peek-char xs i) end (+ i 1)]
    (if (= c "u") (unicode-escape xs end)
    (if (= c "b") (token (scalar-text 8) end)
    (if (= c "f") (token (scalar-text 12) end)
    (if (= c "n") (token "\n" end)
    (if (= c "r") (token "\r" end)
    (if (= c "t") (token "\t" end)
    (if (if (= c "\"") true (if (= c "\\") true (= c "/")))
      (token c end) (bad-token i "invalid escape"))))))))))
(signature scan-string (-> Chars Int Token))
(define scan-string [xs i]
  (let [r (reduce (fn [s unused]
                    (if (not (= s.error "")) s
                      (let [c (peek-char xs s.next) j (+ s.next 1)]
                        (if (= c "") (bad-token s.next "unterminated string")
                        (if (= c "\"") (assoc (assoc s :next j) :error "closed")
                        (if (< (scalar-code c) 32) (bad-token s.next "unescaped control")
                        (if (= c "\\")
                          (let [part (escape-token xs j)]
                            (if (= part.error "") (token (str s.text part.text) part.next) part))
                          (token (str s.text c) j))))))))
                  (token "" i) xs)]
    (if (= r.error "closed") (token r.text r.next) r)))

; Each accepting number state stops before the first non-number character.
(define digit-char [c] (between (scalar-code c) 48 57))
(define number-state [state c]
  (let [digit (digit-char c) exp (if (= c "e") true (= c "E"))]
    (if (= state "start") (if (= c "-") "sign" (if digit (if (= c "0") "zero" "int") "bad"))
    (if (= state "sign") (if digit (if (= c "0") "zero" "int") "bad")
    (if (= state "dot") (if digit "fraction" "bad")
    (if (= state "exp") (if (if (= c "+") true (= c "-")) "power" (if digit "digits" "bad"))
    (if (= state "power") (if digit "digits" "bad")
    (if (= state "digits") (if digit "digits" "end")
    (if exp "exp"
    (if (= state "fraction") (if digit "fraction" "end")
    (if (= c ".") "dot" (if digit (if (= state "zero") "bad" "int") "end"))))))))))))
(signature scan-number (-> Chars Int Parsed))
(define scan-number [xs i]
  (let [r (reduce (fn [s unused]
                    (if (if (= s.state "bad") true (= s.state "end")) s
                      (let [c (peek-char xs s.pos) next (number-state s.state c)]
                        (if (if (= next "bad") true (= next "end")) (assoc s :state next)
                          {:pos (+ s.pos 1) :state next :text (str s.text c)}))))
                  {:pos i :state "start" :text ""} xs)]
    (if (if (= r.state "bad") false (= (number-state r.state "") "end"))
      (accept (JNumber r.text) r.pos) (reject-json r.pos "invalid number"))))
(signature literal-json (-> Chars Int String Json Parsed))
(define literal-json [xs i word value]
  (let [letters (text-chars word)
        end (reduce (fn [j c]
                      (if (< j 0) j (if (= (peek-char xs j) c) (+ j 1) (- -1 j))))
                    i letters)]
    (if (< end 0) (reject-json (- -1 end) "invalid literal") (accept value end))))

(signature read-atom (-> Chars Int Parsed))
(define read-atom [xs i]
  (let [c (peek-char xs i)]
    (if (= c "\"")
      (let [r (scan-string xs (+ i 1))]
        (if (= r.error "") (accept (JString r.text) r.next) (reject-json r.next r.error)))
    (if (= c "t") (literal-json xs i "true" (JBool true))
    (if (= c "f") (literal-json xs i "false" (JBool false))
    (if (= c "n") (literal-json xs i "null" (JNull))
    (if (if (= c "-") true (digit-char c)) (scan-number xs i)
      (reject-json i "expected value"))))))))

; Each fold step consumes at least one scalar or stops. Open containers
; live in the value stack, so siblings and whitespace cost no call depth.
(type Frames (Tagged Top (InArray (Vector Json) Frames)
              (InObject (Vector {:key String :value Json}) String Frames)))
(type Reader {:frames Frames :mode String :result Parsed})
(signature waiting (-> Frames String Int Reader))
(define waiting [frames mode i] {:frames frames :mode mode :result (accept (JNull) i)})
(signature stop-reading (-> Parsed Reader))
(define stop-reading [r] {:frames (Top) :mode "done" :result r})
(signature received (-> Frames Parsed Reader))
(define received [frames r]
  (if (not (= r.error "")) (stop-reading r)
    (match frames
      Top (stop-reading r)
      (InArray items parent) (waiting (InArray (conj items r.value) parent) "comma" r.next)
      (InObject fields key parent)
        (waiting (InObject (conj fields {:key key :value r.value}) "" parent) "comma" r.next))))
(signature read-key (-> Chars Int Frames Reader))
(define read-key [xs i frames]
  (match frames
    (InObject fields unused parent)
      (if (not (= (peek-char xs i) "\"")) (stop-reading (reject-json i "expected key"))
        (let [k (scan-string xs (+ i 1))]
          (if (not (= k.error "")) (stop-reading (reject-json k.next k.error))
            (match (child-at (JObject fields) (Key k.text))
              (Some old) (stop-reading (reject-json i "duplicate key"))
              None (waiting (InObject fields k.text parent) "colon" k.next)))))
    _ (stop-reading (reject-json i "unexpected key"))))
(signature delimiter (-> Frames Int String Reader))
(define delimiter [frames i c]
  (match frames
    (InArray items parent)
      (if (= c "]") (received parent (accept (JArray items) (+ i 1)))
        (if (= c ",") (waiting frames "value" (+ i 1))
          (stop-reading (reject-json i "expected comma or ]"))))
    (InObject fields key parent)
      (if (= c "}") (received parent (accept (JObject fields) (+ i 1)))
        (if (= c ",") (waiting frames "key" (+ i 1))
          (stop-reading (reject-json i "expected comma or }"))))
    Top (stop-reading (reject-json i "trailing input"))))
(signature read-step (-> Chars Reader Reader))
(define read-step [xs s]
  (let [r s.result i r.next c (peek-char xs i) j (+ i 1)]
    (if (not (= r.error "")) s
    (if (whitespace c) (assoc s :result (assoc s.result :next j))
    (if (= s.mode "done") (if (= c "") s (stop-reading (reject-json i "trailing input")))
    (if (= s.mode "comma") (delimiter s.frames i c)
    (if (= s.mode "colon")
      (if (= c ":") (waiting s.frames "value" j) (stop-reading (reject-json i "expected colon")))
    (if (= s.mode "object") (if (= c "}") (delimiter s.frames i c) (read-key xs i s.frames))
    (if (= s.mode "key") (read-key xs i s.frames)
    (if (if (= s.mode "array") (= c "]") false) (delimiter s.frames i c)
    (if (= c "[") (waiting (InArray [] s.frames) "array" j)
    (if (= c "{") (waiting (InObject [] "" s.frames) "object" j)
      (received s.frames (read-atom xs i))))))))))))))

(signature located-error (-> Chars Int String JsonResult))
(define located-error [xs pos reason]
  (let [r (reduce (fn [s c]
                    (if (= s.i pos) s
                      (let [cr (= c "\r") lf (= c "\n") newline (if cr true lf)
                            inc (if cr 1 (if lf (if s.cr 0 1) 0))]
                        {:i (+ s.i 1) :line (+ s.line inc) :cr cr
                         :column (if newline 1 (+ s.column 1))})))
                  {:i 0 :line 1 :cr false :column 1} xs)]
    (JsonError r.line r.column reason)))
; Feed the reader one lexeme at a time so its calls never carry the
; entire document. A second step catches trailing junk in a bare atom
; (for example truex). Error positions remain relative to the document.
(type Stream {:reader Reader :start Int :raw String :quoted Bool :escaped Bool})
(signature feed (-> Reader Int String Reader))
(define feed [reader start raw]
  (let [xs (text-chars raw) local (assoc reader :result (assoc reader.result :next 0))
        step (read-step xs local) at step.result
        end (if (< at.next (count xs)) (read-step xs step) step)
        r end.result]
    (assoc end :result (assoc r :next (+ start r.next)))))
(signature idle (-> Reader Int Stream))
(define idle [reader pos] {:reader reader :start pos :raw "" :quoted false :escaped false})
(signature flush (-> Stream Stream))
(define flush [s]
  (if (= s.raw "") s
    (let [reader (feed s.reader s.start s.raw) r reader.result]
      (idle reader r.next))))
(signature stream-step (-> Stream String Stream))
(define stream-step [s c]
  (let [reader s.reader r reader.result]
    (cond
      (not (= r.error "")) s
      s.quoted
        (let [more (assoc s :raw (str s.raw c))]
          (cond s.escaped (assoc more :escaped false)
                (= c "\\") (assoc more :escaped true)
                (= c "\"") (flush more)
                :else more))
      (cond (= c "[") true (= c "]") true (= c "{") true (= c "}") true
            (= c ":") true (= c ",") true (= c "\"") true :else (whitespace c))
        (let [ready (flush s) prev ready.reader result prev.result i ready.start]
          (cond (not (= result.error "")) ready
                (whitespace c) (assoc ready :start (+ i 1))
                (= c "\"") (assoc (assoc ready :raw c) :quoted true)
                :else (idle (feed prev i c) (+ i 1))))
      :else (assoc s :raw (str s.raw c)))))
(define json-parse [text]
  (let [xs (text-chars text)
        state (flush (reduce stream-step (idle (waiting (Top) "value" 0) 0) xs))
        reader state.reader result reader.result
        final (if (= result.error "") (feed reader state.start "") reader) r final.result]
    (if (= r.error "") (JsonOk r.value) (located-error xs r.next r.error))))
