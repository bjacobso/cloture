(type Task {:id String :letters (Vector String) :done Bool})
(type Model {:query String :selected String :tasks (Vector Task)})

(signature init (-> Model))
(define init []
  {:query "" :selected ""
   :tasks [{:id "book" :letters ["b" "o" "o" "k" " " "t" "r" "a" "i" "n"] :done false}
           {:id "pack" :letters ["p" "a" "c" "k" " " "b" "a" "g"] :done false}
           {:id "call" :letters ["c" "a" "l" "l" " " "s" "a" "m"] :done true}]})

; Compare each suffix ending at the current letter with the query.
(signature matches (-> String Task Bool))
(define matches [query task]
  (let [result
        (reduce (fn [acc letter]
                  (let [tails (map (fn [s] (str s letter)) (conj acc.tails ""))]
                    {:tails tails
                     :hit (if acc.hit true (> (count (filter (fn [s] (= s query)) tails)) 0))}))
                {:tails [] :hit (= query "")} task.letters)]
    result.hit))

(signature view (-> Model View))
(define view [model]
  (let [visible (filter (fn [task] (matches model.query task)) model.tasks)
        done (filter (fn [task] task.done) visible)]
    (reduce (fn [widgets task]
              (let [name (reduce (fn [a b] (str a b)) "" task.letters)]
                (conj widgets (toggle task.id
                  (if (= model.selected task.id) (str name "  ·  selected") name)
                  task.done))))
            [(heading "count" (str (str "Tasks   " (count done))
                                   (str " / " (str (count visible) " complete"))))
             (field "search" "Search tasks" model.query)]
            visible)))

(signature update (-> Model Event Model))
(define update [model event]
  (if (= event.target "search")
    (assoc model :query event.value)
    (assoc (assoc model :selected event.target) :tasks
      (map (fn [task]
             (if (= task.id event.target)
               (assoc task :done (if task.done false true))
               task))
           model.tasks))))
