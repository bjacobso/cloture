import {createServer} from "node:http";
import {execFile} from "node:child_process";
import {resolve} from "node:path";

const MiB = 1024 * 1024;
const utf8 = new TextDecoder("utf-8", {fatal:true, ignoreBOM:true});

// One HTTP/1 request per socket. No worker pool or unbounded dispatch queue.
// The synchronous policy runs before we buffer a body or start a process.
export function createHttpServer({executable, authorize, maxConnections=16,
  timeoutMs=10000, maxBodyBytes=MiB, maxResponseBytes=MiB}) {
  if (typeof authorize !== "function" || typeof executable !== "string" || !executable)
    throw TypeError("a trusted executable and authorize callback are required");
  const binary = resolve(executable);
  for (const [value,limit] of [[maxConnections,1024],[timeoutMs,300000],[maxBodyBytes,MiB],[maxResponseBytes,MiB]]) {
    if (!Number.isInteger(value) || value < 1 || value > limit) throw RangeError(`expected limit in 1..${limit}`);
  }
  let active = 0;
  const used = new WeakSet();
  const server = createServer({maxHeaderSize:16384, headersTimeout:timeoutMs,
    requestTimeout:timeoutMs, connectionsCheckingInterval:Math.min(1000,timeoutMs)}, handle);
  server.maxConnections = maxConnections;
  // Node otherwise silently drops excess fields. Count all within the byte cap.
  server.maxHeadersCount = 0;
  server.on("connection", socket => {
    const deadline = setTimeout(() => socket.destroy(), timeoutMs);
    socket.once("close", () => clearTimeout(deadline));
  });
  server.on("checkContinue", handle);
  server.on("checkExpectation", handle);

  function handle(req,res) {
    const socket = req.socket;
    if (used.has(socket)) return socket.destroy();
    used.add(socket);
    res.shouldKeepAlive = false;
    const send = (status,body=Buffer.from(JSON.stringify({status}))) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(status,{"Content-Type":"application/json","Content-Length":body.length,
        "Connection":"close","Cache-Control":"no-store"});
      res.end(body);
    };
    req.on("error", () => socket.destroy());
    const {method,url:target,headers,headersDistinct} = req;
    if (req.rawHeaders.length > 128) return send(431);
    if (!target.startsWith("/") || /[^\x21-\x7e]/.test(target)) return send(400);
    if (target.length > 8192) return send(414);
    if (["authorization","content-type","host","expect"].some(k=>headersDistinct[k]?.length > 1))
      return send(400);
    if (headers.expect && headers.expect.toLowerCase() !== "100-continue") return send(417);
    if (headers["content-encoding"] || (headers["transfer-encoding"] &&
        headers["transfer-encoding"].toLowerCase() !== "chunked")) return send(415);
    const length = Number(headers["content-length"]??0);
    if (length > maxBodyBytes) return send(413);
    if (!Number.isSafeInteger(length) || length < 0) return send(400);
    let grants;
    try {
      const allowed = authorize({method,target,authorization:headers.authorization,peer:socket.remoteAddress});
      if (!Array.isArray(allowed) || allowed.length > 256) return send(403);
      grants = [...allowed];
      if (grants.some(k=>typeof k !== "string" || !k || Buffer.byteLength(k)>256)) return send(403);
    } catch { return send(403); }
    if (active >= maxConnections) return send(503);
    if (headers.expect) res.writeContinue();
    let bytes = 0;
    // Bound allocation independently of the number of chunks on the wire.
    const buffer = Buffer.allocUnsafe(headers["transfer-encoding"] ? maxBodyBytes : length);
    req.on("data", chunk => {
      if (res.writableEnded) return;
      if (bytes + chunk.length > buffer.length) return send(413);
      bytes += chunk.copy(buffer,bytes);
    });
    req.on("end", () => {
      if (res.writableEnded || socket.destroyed || !req.complete) return;
      let body;
      try { body = utf8.decode(buffer.subarray(0,bytes)); }
      catch { return send(400); }
      if (active >= maxConnections) return send(503);
      const frame = JSON.stringify({method,target,content_type:headers["content-type"]??"",body,grants});
      // Keep the slot until the OS reaps the worker, even on disconnect.
      active++;
      const child = execFile(binary,["--http-request"],{encoding:"buffer",maxBuffer:maxResponseBytes+4,
        timeout:timeoutMs,killSignal:"SIGKILL"},(error,stdout)=>{
        active--;
        socket.off("close",stop);
        if (error || stdout.length < 5 || stdout[3] !== 10) return send(500);
        const status = Number(stdout.toString("latin1",0,3));
        if (status !== 200 && !(status >= 400 && status <= 599 && Number.isInteger(status))) return send(500);
        send(status,stdout.subarray(4));
      });
      function stop() { child.kill("SIGKILL"); }
      socket.once("close",stop);
      child.stdin.on("error",stop);
      child.stdin.end(frame);
    });
  }
  return server;
}
