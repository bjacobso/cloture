"""Exercise an active stdio tool with a cooperative, deliberately slow provider."""
import json
from pathlib import Path
import select
import subprocess
import tempfile


def run(binary):
    peer = subprocess.Popen([binary, "--mcp"], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, bufsize=0)

    def send(method, params, key=None):
        message = dict(jsonrpc="2.0", method=method, params=params)
        if key is not None:
            message["id"] = key
        peer.stdin.write(json.dumps(message).encode() + b"\n")

    def receive(stream):
        assert select.select([stream], [], [], 3)[0], "MCP response timeout"
        line = stream.readline()
        assert line, "unexpected EOF"
        return line

    try:
        send("initialize", dict(protocolVersion="2025-06-18", capabilities={},
                                clientInfo=dict(name="test", version="1")), 0)
        assert json.loads(receive(peer.stdout))["id"] == 0
        send("notifications/initialized", {})
        for key, other in [(7, "7"), ("7", 7)]:
            send("tools/call", dict(name="get_user", arguments=dict(id=99)), key)
            assert receive(peer.stderr) == b"dispatch\n"
            send("notifications/cancelled", dict(requestId=other))
            send("notifications/cancelled", dict(requestId=key, reason=False))
            assert not select.select([peer.stdout, peer.stderr], [], [], 0.05)[0]
            send("notifications/cancelled", dict(requestId=key))
            assert receive(peer.stderr) == b"cancelled\n"
            send("ping", {}, "after")
            assert json.loads(receive(peer.stdout)) == dict(jsonrpc="2.0", id="after", result={})
            send("tools/call", dict(name="get_user", arguments=dict(id=1)), key)
            assert receive(peer.stderr) == b"dispatch\n"
            reply = json.loads(receive(peer.stdout))
            assert reply["id"] == key
            assert reply["result"]["structuredContent"] == {"success": {"score": 40}}
        peer.stdin.close()
        assert peer.wait(timeout=3) == 0
    finally:
        if peer.poll() is None:
            peer.kill()
            peer.wait()


with tempfile.TemporaryDirectory() as directory:
    host = Path(directory) / "host.blood.in"
    binary = Path(directory) / "server"
    source = Path("examples/http-host.blood.in").read_text()
    source = source.replace("    let result = try forma.app.mcp_json",
                            '    std.sys.Stdio.eprintln("dispatch")\n    let result = try forma.app.mcp_json')
    source = source.replace(".Handle(users), mut limits, cancel)", ".Controlled(waiting), mut limits, cancel)")
    source = source.replace("if cancel.load(std.sync.Ordering.Acquire) { return true }",
                            'if cancel.load(std.sync.Ordering.Acquire) { std.sys.Stdio.eprintln("cancelled"); return true }')
    host.write_text(source + """
priv fn waiting(key: str, args: Vec<Data>, cancel: Atomic<bool>) -> Reply {
    if args[0] is .Int(99) {
        while !cancel.load(std.sync.Ordering.Acquire) {}
    }
    users(key, args)
}
""")
    subprocess.run(["scripts/build-app", binary, host, "--manifest", "examples/http-app.json"],
                   stdin=subprocess.DEVNULL, timeout=300, check=True)
    run(binary)
    print("MCP: interrupted live tools, preserved numeric/text IDs, retried both on one connection")
