(import "../../preludes/text.lisp" [index-of])
(type Task {:id String :title String :done Bool})
(type Model {:query String :selected String :tasks (Vector Task)})

(signature init (-> Model))
(define init []
  {:query "" :selected ""
   :tasks [{:id "book" :title "book train" :done false}
           {:id "pack" :title "pack bag" :done false}
           {:id "call" :title "call sam" :done true}]})

(signature matches (-> String Task Bool))
(define matches [query task] (>= (index-of task.title query) 0))

(signature view (-> Model View))
(define view [model]
  (let [visible (filter (fn [task] (matches model.query task)) model.tasks)
        done (filter (fn [task] task.done) visible)]
    (reduce (fn [widgets task]
              (conj widgets (toggle task.id
                (if (= model.selected task.id) (str task.title "  ·  selected") task.title)
                task.done)))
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
