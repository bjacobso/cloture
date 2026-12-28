(import "../../preludes/operations.lisp" [endpoint route mcp-tool])
(endpoint Submit submit
  [(route "POST" "/expenses" ["body"] [])]
  ["expenses.submit"]
  [(mcp-tool "submit_expense" "Store and assess a submission." ["request"])])
(endpoint Import ingest
  [(route "POST" "/expenses/import" ["body"] [])]
  ["expenses.import"]
  [(mcp-tool "import_expenses" "Parse a semicolon-delimited batch." ["text"])])
(define API [Submit Import])
