# Local test server for bingo. Never touches the live Game:
# - Every JavaScript file that loads the Firebase SDK from gstatic gets the fake Firestore in bingo/_dev/fake-firebase/
#   instead, which keeps its data in the browser's localStorage.
# - The fake firebase-auth.js keeps Accounts (name and password) in the browser too, and the fake Firestore takes any
#   password and doesn't enforce firestore.rules.
# Files are read on every request, so edits show up on reload.
#
#   python bingo/_dev/serve.py                       serves this working copy on http://127.0.0.1:8710/bingo/
#   python bingo/_dev/serve.py --port 8711 --root D:/tmp/old
#                                                    serves another tree holding bingo/, e.g. from git archive
import argparse
import http.server
import pathlib
import re

HERE = pathlib.Path(__file__).resolve().parent
SDK = re.compile(r"https://www\.gstatic\.com/firebasejs/[\d.]+/")
FAKE_ROUTE = "/_fake-firebase/"

parser = argparse.ArgumentParser()
parser.add_argument("--port", type=int, default=8710)
parser.add_argument("--root", type=pathlib.Path, default=HERE.parents[1], help="folder that holds bingo/")
args = parser.parse_args()
root = args.root.resolve()


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".json": "application/json",
                     ".woff2": "font/woff2"}

    def __init__(self, *handler_args, **kwargs):
        super().__init__(*handler_args, directory=str(root), **kwargs)

    def send_text(self, body, content_type):
        data = body.encode()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path.startswith(FAKE_ROUTE):
            file = HERE / "fake-firebase" / path[len(FAKE_ROUTE):]
            if file.is_file():
                return self.send_text(file.read_text(encoding="utf-8"), "text/javascript")
        elif path.endswith(".js"):
            file = pathlib.Path(self.translate_path(path))
            if file.is_file():
                return self.send_text(SDK.sub(FAKE_ROUTE, file.read_text(encoding="utf-8")), "text/javascript")
        return super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *log_args):
        pass


print(f"Serving {root / 'bingo'} on http://127.0.0.1:{args.port}/bingo/ with the fake Firestore", flush=True)
http.server.ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()
