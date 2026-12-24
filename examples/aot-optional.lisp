(type Details {:id Int :vendor (Optional String)})
(: vendor (-> Details String))
(define vendor [details]
  (match details.vendor
    (Some name) name
    None "missing"))

[(vendor {:id 1})
 (vendor {:id 2 :vendor None})
 (vendor {:id 3 :vendor "Ada"})
 (vendor {:id 4 :vendor (Some "Kai")})]
