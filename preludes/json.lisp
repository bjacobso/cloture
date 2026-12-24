; Object entries retain insertion order. Number tokens retain their spelling,
; including integers too large to fit the machine Int.
(export Json JNull JBool JNumber JString JArray JObject JsonStep Key Index json-at json-update)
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
