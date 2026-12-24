(type Tree (Tagged Empty (Leaf Int) (Branch Tree Tree)))

(define sum [tree]
  (match tree
    Empty 0
    (Leaf value) value
    (Branch left right) (+ (sum left) (sum right))))

(sum (Branch (Leaf 12) (Branch (Empty) (Leaf 30))))
