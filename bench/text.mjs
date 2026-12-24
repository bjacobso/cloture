import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createSession} from "../wasm/session.mjs";

const library = readFileSync("preludes/text.lisp", "utf8");
const session = await createSession(await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm")));
const bad = "{:ok false :value 0}";
const cases = [
  ['(split "" ",")', '[""]'], ['(split "a" ",")', '["a"]'],
  ['(split "::a::::b::" "::")', '["" "a" "" "b" ""]'],
  ['(split "🧾é" "")', '["🧾" "é"]'], ['(split "aaa" "aa")', '["" "a"]'],
  ['(join ":" [])', '""'], ['(join ":" ["" "b" ""])', '":b:"'],
  ['(trim " \\ta  b\\n\\r")', '"a  b"'], ['(trim "  ")', '""'],
  ['(index-of "" "")', "0"], ['(index-of "abc" "d")', "-1"],
  ['(index-of "🧾aab" "ab")', "2"], ['(index-of "aaa" "aa")', "0"],
  ['(slice "🧾é!" 1 2)', '"é"'], ['(slice "hi" -1 10)', '"hi"'],
  ['(slice "hi" 2 1)', '""'], ['(starts-with? "" "")', "true"],
  ['(starts-with? "ab" "abc")', "false"], ['(ends-with? "aé" "é")', "true"],
  ['(ends-with? "" "z")', "false"], ['(upper "azÉ!")', '"AZÉ!"'],
  ['(lower "AZé!")', '"azé!"'], ['(pad-left "5" 4 "ab")', '"aba5"'],
  ['(pad-left "abc" 2 "0")', '"abc"'], ['(pad-left "x" 3 "")', '"x"'],
  ['(format-int -12)', '"-12"'], ['(parse-int "+0001")', "{:ok true :value 1}"],
  ...["", "-", "+", "1x", " 2", "9223372036854775808", "-9223372036854775809"]
    .map(s => [`(parse-int "${s}")`, bad]),
  ...["-9223372036854775808", "0", "9223372036854775807"]
    .map(s => [`(parse-int (format-int ${s}))`, `{:ok true :value ${s}}`])
];
try {
  for (const [expr, expected] of cases) {
    const project = {format:"forma-source/v1",entry:"/test.lisp",preludes:[],files:[
      {path:"/text.lisp",source:library},
      {path:"/test.lisp",source:`(import "./text.lisp" [split join trim index-of slice starts-with? ends-with? upper lower pad-left parse-int format-int])\n${expr}`}
    ]};
    const actual = execFileSync("./forma", ["project","run","-"], {input:JSON.stringify(project),encoding:"utf8"});
    assert.equal(actual.trim(), expected, expr);
    assert.equal(session.project(project), expected, expr);
  }
  console.log(`Text: ${cases.length} checks each on native and Wasm`);
} finally { session.dispose(); }
