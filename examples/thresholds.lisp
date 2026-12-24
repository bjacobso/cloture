(import "../preludes/thresholds.lisp" [limits])

(limits Review Admit age 17)
[(get Review :min) (get Admit :min)]
