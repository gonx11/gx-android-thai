#!/usr/bin/env python3
"""Desktop shortcut for T3 Thai on the paired Xiaomi. Run in GON's graphical session."""
import fcntl
import os
from pathlib import Path
import signal
from socketserver import UnixStreamServer
from http.server import BaseHTTPRequestHandler
import subprocess
import time

ADB = [str(Path.home() / "Android/Sdk/platform-tools/adb"), "-s", "210017af7d85"]
DEVICE = "tcp:38417"
TARGET = "http://localhost:3773/settings/tools"
BASE = Path(os.environ.get("XDG_RUNTIME_DIR", "/run/user/" + str(os.getuid()))) / "t3-thai"
SOCKET = BASE / "desktop.sock"
LOCAL = "localfilesystem:" + str(SOCKET)


def adb(*args):
    try:
        p = subprocess.run(ADB + list(args), text=True, capture_output=True, timeout=3)
        return p.stdout if p.returncode == 0 else None
    except (OSError, subprocess.TimeoutExpired):
        return None


def own_mapping():
    return any(row.split()[-2:] == [DEVICE, LOCAL] for row in (adb("reverse", "--list") or "").splitlines())


def connect():
    if adb("get-state") != "device\n":
        return False
    return own_mapping() or adb("reverse", "--no-rebind", DEVICE, LOCAL) is not None


def foreground():
    return any("mCurrentFocus=" in line and " com.t3tools.t3code/" in line
               for line in (adb("shell", "dumpsys", "window") or "").splitlines())


def allowed(path, headers):
    return (path == "/t3/mcp" and headers.get("Host") == "127.0.0.1:38417"
            and headers.get("X-T3-Desktop") == "open-mcp"
            and not headers.get("Origin") and not headers.get("Transfer-Encoding")
            and headers.get("Content-Length", "0") == "0")


class Action(BaseHTTPRequestHandler):
    timeout = 2

    def log_message(self, *args):
        pass

    def do_POST(self):
        status = 403
        if allowed(self.path, self.headers):
            if time.monotonic() < self.server.next_open:
                status = 429
            elif foreground():
                self.server.next_open = time.monotonic() + 4
                try:
                    result = subprocess.run(["/usr/bin/xdg-open", TARGET], timeout=3,
                                            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                            stderr=subprocess.DEVNULL)
                    status = 204 if result.returncode == 0 else 503
                except (OSError, subprocess.TimeoutExpired):
                    status = 503
                print("Desktop MCP request", status, flush=True)
        self.send_response_only(status)
        self.send_header("Content-Length", "0")
        self.send_header("Connection", "close")
        self.end_headers()


def main():
    os.umask(0o077)
    BASE.mkdir(mode=0o700, exist_ok=True)
    lock = (BASE/"desktop.lock").open("a")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("T3 USB is already running.")
        return
    SOCKET.unlink(missing_ok=True)
    def stop(*_):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, stop)
    try:
        with UnixStreamServer(str(SOCKET), Action) as service:
            service.next_open = 0
            service.timeout = 2
            next_check = 0
            online = None
            while True:
                if time.monotonic() >= next_check:
                    ready = connect()
                    if online != ready:
                        print("USB ready" if ready else "Waiting for Xiaomi USB", flush=True)
                    online = ready
                    next_check = time.monotonic() + (12 if ready else 4)
                service.handle_request()
    except KeyboardInterrupt:
        pass
    finally:
        if own_mapping():
            adb("reverse", "--remove", DEVICE)
        SOCKET.unlink(missing_ok=True)
        lock.close()


if __name__ == "__main__":
    main()
