(import "../preludes/operations.lisp" [endpoint route status mcp-tool])

(define user-path "/users/:id")
(define missing (status "Missing" 404))
(define rejected (status "Rejected" 422))

(endpoint Lookup lookup
  [(route "GET" user-path ["path:id"] [missing])]
  ["users.get"]
  [(mcp-tool "get_user" "Look up a user's score." ["id"])])

(endpoint Update update
  [(route "POST" (str user-path "/update") ["path:id"] [rejected])]
  ["users.update"]
  [(mcp-tool "update_user" "Increment the user's score." ["id"])])

(endpoint Adjust adjust
  [(route "POST" user-path ["path:id" "query:add" "body"] [missing rejected])]
  ["users.adjust"]
  [(mcp-tool "adjust_score" "Add to or replace a score." ["id" "add" "change"])])

(endpoint Echo echo
  [(route "GET" "/echo/:text" ["path:text" "query:label"] [])]
  ["echo.text"]
  [(mcp-tool "echo_text" "Return labeled text." ["text" "label"])])

(define UsersAPI [Lookup Update Adjust Echo])
