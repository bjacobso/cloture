(export Person Org person organization)
(type Person {:id String :role String :manager String})
(type Org {:roles (Vector String) :people (Vector Person)})

(macro (person id role manager)
  :types {:id String :role String :manager String}
  :ir Person
  {:id id :role role :manager manager})

(macro (org-data roles people)
  :types {:roles (Vector String) :people (Vector Person)}
  :ir Org
  {:roles roles :people people})

(define-for-syntax check-people [roles people i]
  (if (= i (count people)) true
    (let [row (nth people i) args (syntax-children row)]
      (if (not (= (count args) 4)) (syntax-error row "expected person, role and manager")
        (let [role (nth args 2) key (syntax-token role)]
          (if (reduce (fn [found r] (if found true (= key (syntax-token r)))) false roles)
            (check-people roles people (+ i 1))
            (syntax-error role "unknown person role")))))))

(define-for-syntax org-people [roles people]
  (if (not (= (syntax-kind roles) "vector")) (syntax-error roles "expected a role vector")
    (if (not (= (syntax-kind people) "vector")) (syntax-error people "expected a person vector")
      (if (check-people (syntax-children roles) (syntax-children people) 0)
        people (syntax-error people "invalid people")))))

(macro (organization roles people)
  `(org-data ~roles ~(compute (org-people (syntax roles) (syntax people)))))
