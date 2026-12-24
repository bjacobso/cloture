(export unless)
(macro (unless condition body otherwise)
  `(if ~condition ~otherwise ~body))
