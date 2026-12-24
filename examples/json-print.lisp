(import "../preludes/json.lisp" [Json JNull JBool JNumber JString JArray JObject
  json-print json-canonical json-indented])
(define sample
  (JObject [{:key "🙂" :value (JArray [(JBool true) (JNull)])}
            {:key "aa" :value (JNumber "9007199254740993")}
            {:key (scalar-text 57344) :value (JArray [])}
            {:key "a" :value (JObject [{:key "z" :value (JBool false)}
                                        {:key "y" :value (JObject [])}])}]))
[(= (json-print sample) "{\"🙂\":[true,null],\"aa\":9007199254740993,\"\":[],\"a\":{\"z\":false,\"y\":{}}}")
 (= (json-canonical sample) "{\"a\":{\"y\":{},\"z\":false},\"aa\":9007199254740993,\"\":[],\"🙂\":[true,null]}")
 (= (json-indented sample) "{\n  \"a\": {\n    \"y\": {},\n    \"z\": false\n  },\n  \"aa\": 9007199254740993,\n  \"\": [],\n  \"🙂\": [\n    true,\n    null\n  ]\n}")
 (= (json-print (JString (str (scalar-text 0) (str (scalar-text 31) "\"\\/\n\t\r"))))
    "\"\\u0000\\u001f\\\"\\\\/\\n\\t\\r\"")]
