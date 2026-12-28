// Serve only the demo assets, even when started from the repository root.
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {reviewFiles} from "./review-files.mjs";

const routes = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/app.mjs", ["app.mjs", "text/javascript"]],
  ["/review-files.mjs", ["review-files.mjs","text/javascript"]],
  ["/review.lisp", ["../../examples/expenses/review.lisp","text/plain; charset=utf-8"]],
  ["/sample.txt", ["../../examples/expenses/sample.txt","text/plain; charset=utf-8"]],
  ...reviewFiles.map(path=>[`/${path}`,[`../../${path}`,"text/plain; charset=utf-8"]]),
  ["/live.mjs", ["live.mjs", "text/javascript"]],
  ["/canvas.mjs", ["canvas.mjs", "text/javascript"]],
  ["/scene/surface.wasm", ["../../build/scene/surface.wasm", "application/wasm"]],
  ["/scene/ui.wgsl", ["../../build/scene/ui.wgsl", "text/plain"]],
  ...["window","render","abi","trap","host","editor"].map(name =>
    [`/scene/${name}.js`, [`../../build/scene/${name}.js`, "text/javascript"]]),
  ["/session.mjs", ["../../wasm/session.mjs", "text/javascript"]],
  ["/session.wasm", ["../../build/forma-session-v1.wasm", "application/wasm"]],
  ["/sequence.lisp", ["../../preludes/sequence.lisp", "text/plain; charset=utf-8"]],
  ["/text.lisp", ["../../preludes/text.lisp", "text/plain; charset=utf-8"]],
  ...["ui", "tasks", "light"].map(name =>
    [`/${name}.lisp`, [`../ui/${name}.lisp`, "text/plain; charset=utf-8"]])
]);
export const server = createServer(async (req, res) => {
  const route = routes.get(req.url);
  if (!route) return res.writeHead(404).end();
  try {
    const data = await readFile(new URL(route[0], import.meta.url));
    res.writeHead(200, {"Content-Type":route[1], "Cache-Control":"no-store"}).end(data);
  } catch {
    res.writeHead(500).end(`Missing ${route[0]}`);
  }
});
server.listen(Number(process.env.PORT ?? 48137), "127.0.0.1",
  () => console.log(`http://127.0.0.1:${server.address().port}/`));
