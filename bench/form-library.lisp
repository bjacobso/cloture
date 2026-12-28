; The typed expression macro already checks and captures the Symbol.
(macro (named builder name args ...)
  `(define ~name (~builder ~name ~@args)))
