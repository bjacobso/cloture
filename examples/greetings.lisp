(import "../preludes/operations.lisp" [operation http-post rpc tool])

(type Request {:name String})
(type Greeting {:message String})

(define greet [request]
  {:message (str "Hello, " (get request :name))})

(operation Greet Request Greeting greet)

{:http (http-post Greet "/greetings")
 :rpc (rpc Greet "greet")
 :mcp (tool Greet "greet" "Greet someone by name")
 :example (greet {:name "Ada"})}
