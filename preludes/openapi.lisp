; Pure projection of one checked HTTP contract. Schemas cross the session
; boundary as opaque JSON strings. Group failures in declaration order.
(type Segment {:parameter Bool :text String})
(type Argument {:location String :name String :schema String :index Int})
(type Failure {:status Int :name String :payload String})
(type Route {:entry String :method String :segments (Vector Segment)
             :args (Vector Argument) :result String :failures (Vector Failure)})

(: add-segment (-> String Segment String))
(define add-segment [path segment]
  (str (str path "/")
       (if segment.parameter (str "{" (str segment.text "}")) segment.text)))

(: body-arg (-> Argument Bool))
(define body-arg [arg] (= arg.location "body"))

(: parameter (-> Argument {:in String :name String :required Bool :schema String}))
(define parameter [arg]
  {:in arg.location :name arg.name :required true :schema arg.schema})

(define content [schema] {:application/json {:schema schema}})

(type (Content schema) {:application/json {:schema schema}})
(type ErrorBody {:type String :additionalProperties Bool :required (Vector String)
                 :properties {:error {:const String} :payload String}})
(type ErrorGroup {:status Int :description String :schemas (Vector ErrorBody)})

(signature add-failure (-> (Vector ErrorGroup) Failure (Vector ErrorGroup)))
(define add-failure [groups failure]
  (let [schema {:type "object" :additionalProperties false
                :required ["error" "payload"]
                :properties {:error {:const failure.name} :payload failure.payload}}
        same (fn [group] (= group.status failure.status))]
    (if (= (count (filter same groups)) 0)
      (conj groups {:status failure.status :description failure.name :schemas [schema]})
      (map (fn [group]
             (if (same group)
               {:status group.status :description (str group.description (str " or " failure.name))
                :schemas (conj group.schemas schema)}
               group)) groups))))

(signature group-errors (-> (Vector Failure) (Vector ErrorGroup)))
(define group-errors [failures] (reduce add-failure [] failures))

(type (Response schema) {:status Int :description String :content (Content schema)})
(type Operation
  {:path String :operationId String
   :parameters (Vector {:in String :name String :required Bool :schema String})
   :bodies (Vector {:required Bool :content (Content String)})
   :success (Response String) :errors (Vector ErrorGroup)
   :client {:method String :path String
            :bindings (Vector {:in String :name String :index Int})}})

(: generate-route (-> Route Operation))
(define generate-route [route]
  (let [args route.args
        segments route.segments
        path (if (= (count segments) 0) "/" (reduce add-segment "" segments))]
    {:path path
     :operationId route.entry
     :parameters (map parameter (filter (fn [a] (not (body-arg a))) args))
     :bodies (map (fn [a] {:required true :content (content a.schema)}) (filter body-arg args))
     :success {:status 200 :description "Success" :content (content route.result)}
     :errors (group-errors route.failures)
     :client {:method route.method :path path
              :bindings (map (fn [a] {:in a.location :name a.name :index a.index}) args)}}))
