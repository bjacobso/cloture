(export operation http-post rpc tool endpoint route status mcp-tool)

(type OperationIR
  {:name Symbol :input Type :output Type :handler Symbol})

(form (operation name input output handler)
  :types {:name Symbol :input Type :output Type :handler (Ref (-> input output))}
  :ir OperationIR
  {:name name :input input :output output :handler handler})

(: http-post (-> OperationIR String {:method String :path String :operation OperationIR}))
(define http-post [op path]
  {:method "POST" :path path :operation op})

(: rpc (-> OperationIR String {:method String :operation OperationIR}))
(define rpc [op method]
  {:method method :operation op})

(: tool (-> OperationIR String String {:name String :description String :operation OperationIR}))
(define tool [op name description]
  {:name name :description description :operation op})

; Build-time bindings for exported Effect functions. EntryRef checks the
; handler and captures its resolved name without executing its body.
(type FailureStatus {:name String :status Int})
(type RouteIR {:method String :path String :args (Vector String) :failures (Vector FailureStatus)})
(type ToolIR {:name String :description String :args (Vector String)})
(type EndpointIR {:entry EntryRef :http (Vector RouteIR) :rpc (Vector String) :mcp (Vector ToolIR)})

(: status (-> String Int FailureStatus))
(define status [name code] {:name name :status code})

(: route (-> String String (Vector String) (Vector FailureStatus) RouteIR))
(define route [method path args failures]
  {:method method :path path :args args :failures failures})

(: mcp-tool (-> String String (Vector String) ToolIR))
(define mcp-tool [name description args]
  {:name name :description description :args args})

(form (endpoint name handler routes methods tools)
  :types {:name Symbol :handler EntryRef :routes (Vector RouteIR)
          :methods (Vector String) :tools (Vector ToolIR)}
  :ir EndpointIR
  {:entry handler :http routes :rpc methods :mcp tools})
