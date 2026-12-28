"""Python host for libforma-v1. Build with node scripts/build-native.mjs."""

import ctypes as c
import json
import math
import sys
import threading
import weakref
from dataclasses import dataclass
from pathlib import Path

VERSION = "forma-session/v1"
_DEFAULTS = dict(steps=1_000_000, requests=10_000, depth=128, memory_bytes=64 << 20,
                 output_bytes=1 << 20, parse_nodes=100_000, parse_depth=128, check_steps=1_000_000,
                 lower_steps=1_000_000, expand_steps=1_000_000, solver_steps=1_000_000,
                 temporary_bytes=64 << 20)
_extension = "dylib" if sys.platform == "darwin" else "so"
_lib = c.CDLL(str(Path(__file__).resolve().parents[1] / "build" / f"libforma-v1.{_extension}"))
_lib.forma_v1_open.argtypes = []
_lib.forma_v1_open.restype = c.c_void_p
_lib.forma_v1_open_isolated.argtypes = [c.c_char_p, c.c_size_t]
_lib.forma_v1_open_isolated.restype = c.c_void_p
_lib.forma_v1_heap_bytes.argtypes = [c.c_void_p]
_lib.forma_v1_heap_bytes.restype = c.c_size_t
_lib.forma_v1_cancel.argtypes = [c.c_void_p]
_lib.forma_v1_cancel.restype = c.c_int
_lib.forma_v1_request.argtypes = [c.c_void_p, c.c_char_p, c.c_size_t,
                                  c.POINTER(c.c_void_p), c.POINTER(c.c_size_t)]
_lib.forma_v1_request.restype = c.c_int32
_lib.forma_v1_close.argtypes = [c.POINTER(c.c_void_p)]
_lib.forma_v1_close.restype = None


class FormaError(Exception):
    def __init__(self, operation, message, diagnostic=None):
        self.operation = operation
        self.diagnostic = diagnostic
        super().__init__(message)


@dataclass(frozen=True)
class Keyword:
    value: str

    def __post_init__(self):
        if not isinstance(self.value, str) or not self.value.startswith(":") or len(self.value) < 2:
            raise ValueError("Expected a keyword such as :active")


def _limits(base, options):
    if options.keys() - _DEFAULTS.keys():
        raise ValueError("Unknown Forma limit")
    result = {**base, **options}
    for key, value in result.items():
        maximum = 128 if key in ("depth", "parse_depth") else 0xffffffff
        if key in ("memory_bytes", "temporary_bytes"):
            maximum = (1 << 64) - 1
        if type(value) is not int or not 0 <= value <= maximum:
            raise ValueError(f"Invalid limit: {key}")
    return result


def _encode(value, tokens, depth=0):
    if depth > 128:
        raise ValueError("Host data depth limit")
    if value is None:
        tokens.append("n")
    elif isinstance(value, bool):
        tokens.append("t" if value else "f")
    elif isinstance(value, int):
        if not -(1 << 63) <= value < (1 << 63):
            raise ValueError("Expected signed 64-bit Int")
        tokens.append("i" + str(value))
    elif isinstance(value, float):
        if not math.isfinite(value):
            raise ValueError("Expected finite Float")
        tokens.append("d" + repr(value))
    elif isinstance(value, str):
        tokens.append("s" + value)
    elif isinstance(value, Keyword):
        tokens.append(value.value)
    elif isinstance(value, (list, tuple)):
        tokens.append(f"v{len(value)}")
        for item in value:
            _encode(item, tokens, depth + 1)
    elif isinstance(value, dict):
        tokens.append(f"r{len(value)}")
        for key, item in value.items():
            if not isinstance(key, str) or not key:
                raise ValueError("Expected a nonempty field name")
            tokens.append(":" + key)
            _encode(item, tokens, depth + 1)
    else:
        raise TypeError("Expected Forma data")


def _decode(tokens):
    token = next(tokens)
    tag, payload = token[0], token[1:]
    if tag == "n":
        return None
    if tag in ("t", "f"):
        return tag == "t"
    if tag == "s":
        return payload
    if tag == ":":
        return Keyword(token)
    if tag == "i":
        return int(payload)
    if tag == "d":
        return float(payload)
    if tag == "v":
        return [_decode(tokens) for _ in range(int(payload))]
    if tag == "r":
        return {next(tokens)[1:]: _decode(tokens) for _ in range(int(payload))}
    raise ValueError("Invalid Forma data")


class Session:
    version = VERSION

    def __init__(self, *, physical_memory_bytes=None, **limits):
        self._defaults = _limits(_DEFAULTS, limits)
        self._lock = threading.RLock()
        self._lifetime = threading.Lock()
        self._paused = False
        self._ceiling = physical_memory_bytes
        self._revision = (None, 0)
        if physical_memory_bytes is None:
            handle = _lib.forma_v1_open()
        else:
            if type(physical_memory_bytes) is not int or not 0 < physical_memory_bytes <= sys.maxsize:
                raise ValueError("Invalid limit: physical_memory_bytes")
            worker = Path(_lib._name).with_name("forma-worker-v1")
            handle = _lib.forma_v1_open_isolated(bytes(worker), physical_memory_bytes)
            if not handle:
                raise FormaError("open", "Cannot start isolated worker; check executable and physical memory limit")
        self._handle = c.c_void_p(handle)
        if not self._handle:
            raise FormaError("open", "Native session allocation failed")
        self._dispose = weakref.finalize(self, _lib.forma_v1_close, c.byref(self._handle))

    @property
    def physical_memory_bytes(self):
        return self._ceiling

    @property
    def heap_bytes(self):
        with self._lock:
            return _lib.forma_v1_heap_bytes(self._handle)

    @property
    def disposed(self):
        return not self._dispose.alive

    def __enter__(self):
        if self.disposed:
            raise FormaError("open", "Session disposed")
        return self

    def __exit__(self, *exc):
        self.close()

    def close(self):
        with self._lock:
            if self._paused:
                raise FormaError("close", "Session busy")
            with self._lifetime:
                self._dispose()

    def cancel(self):
        """Signal the current operation from another thread; idle calls return False."""
        with self._lifetime:
            return bool(_lib.forma_v1_cancel(self._handle))

    def load(self, path, source, **limits):
        return self._request("load", path, source, [], limits)

    def revise(self, path, source, **limits):
        return self._request("revise", path, source, [], limits)

    def project(self, bundle, **limits):
        return self._request("project", "project", json.dumps(bundle, ensure_ascii=False), [], limits)

    def revise_project(self, bundle, **limits):
        return self._request("reviseProject", "project", json.dumps(bundle, ensure_ascii=False), [], limits)

    def outline(self, path, source, **limits):
        return json.loads(self._request("outline", path, source, [], limits))

    def inspect(self, path, source, **limits):
        return self._request("inspect", path, source, [], limits)

    def probe(self, path, source, **limits):
        return self._request("probe", path, source, [], limits)

    def call(self, name, args=(), **limits):
        return self._call("call", name, args, "", None, limits)

    def debug(self, name, args, at, on_pause, **limits):
        if self._ceiling is not None:
            raise ValueError("Debugging requires an in-process session")
        if not isinstance(at, str) or not at or not callable(on_pause):
            raise TypeError("Expected breakpoint location and pause callback")
        return self._call("debug", name, args, at, on_pause, limits)

    def _call(self, op, name, args, at, on_pause, limits):
        if not isinstance(args, (tuple, list)):
            raise TypeError("Expected argument list")
        tokens = []
        for item in args:
            _encode(item, tokens)
        result = iter(json.loads(self._request(op, name, at, tokens, limits, on_pause)))
        value = _decode(result)
        if next(result, None) is not None:
            raise ValueError("Trailing Forma data")
        return value

    def _request(self, op, name, source, args, options, on_pause=None):
        if not isinstance(name, str) or not name or not isinstance(source, str):
            raise TypeError("Expected a name and source text")
        limits = _limits(self._defaults, options)
        words = list(limits.values())
        if max(words[3], words[11]) > 0xffffffff:
            words.extend([words[3] >> 32, words[11] >> 32])
            words[3] &= 0xffffffff
            words[11] &= 0xffffffff
        request = dict(op=op, name=name, source=source, args=args, limits=words, structured=True)
        reply, size = c.c_void_p(), c.c_size_t()
        # ctypes releases the GIL. Keep the lock until the borrowed reply is copied.
        with self._lock:
            if self._paused:
                raise FormaError(op, "Session busy")
            if self.disposed:
                raise FormaError(op, "Session disposed")
            last, number = self._revision
            number = number + 1 if last == op else 1
            if op in ("revise", "reviseProject") and number % 30 == 0:
                request["checkpoint"] = number
            message = json.dumps(request, ensure_ascii=False, separators=(",", ":")).encode()
            status = _lib.forma_v1_request(self._handle, message, len(message), c.byref(reply), c.byref(size))
            if status == 7:
                self._paused = True
                try:
                    key, (site, depth, bindings) = _decode(iter(json.loads(c.string_at(reply, size.value))))
                    if key != "F#debug" or on_pause is None:
                        raise FormaError(op, "Unexpected breakpoint")
                    on_pause(dict(site=site, depth=depth, bindings=bindings))
                finally:
                    self._paused = False
                    resume = b'["s","n"]'
                    status = _lib.forma_v1_request(self._handle, resume, len(resume), c.byref(reply), c.byref(size))
            if status == 0 and op in ("load", "project", "revise", "reviseProject"):
                self._revision = (op, number)
            if status == 3:
                with self._lifetime:
                    self._dispose()
                raise FormaError(op, "Native session stopped")
            if status == 4:
                raise FormaError(op, "Session message exceeds 1 MiB")
            if status == 5:
                raise FormaError(op, "Physical memory limit exhausted")
            if status == 6:
                raise FormaError(op, "Session recovery log limit exhausted")
            if status not in (0, 1):
                raise FormaError(op, "Invalid native request")
            text = c.string_at(reply, size.value).decode()
        if status:
            if text.startswith('{"message":'):
                try:
                    diagnostic = json.loads(text)
                except json.JSONDecodeError:
                    pass
                else:
                    raise FormaError(op, diagnostic["message"], diagnostic)
            raise FormaError(op, text)
        return text
