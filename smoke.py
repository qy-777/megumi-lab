"""Serve the built site on an ephemeral loopback port and run the browser suite."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
from threading import Thread

ROOT = Path(__file__).resolve().parent


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        if len(args) >= 2 and str(args[1]).startswith(("4", "5")):
            super().log_message(*args)


if __name__ == "__main__":
    if not (ROOT / "dist/examples.json").is_file():
        raise SystemExit("Build the site first")
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "dist"))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            subprocess.run(["node", "check.cjs", f"http://127.0.0.1:{server.server_port}/"],
                           cwd=ROOT, check=True)
        finally:
            server.shutdown()
