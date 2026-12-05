import argparse
import threading
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def main():
    root = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description="启动本地静态文件服务器")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--no-open", action="store_true", help="不自动打开浏览器")
    args = parser.parse_args()

    class Handler(SimpleHTTPRequestHandler):
        def end_headers(self):
            # 开发时总是取最新文件，避免浏览器用旧脚本.
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

    handler = partial(Handler, directory=str(root))
    url = f"http://{args.host}:{args.port}/"

    with ThreadingHTTPServer((args.host, args.port), handler) as server:
        print(f"Serving {root}")
        print(f"Open {url}")
        if not args.no_open:
            threading.Timer(0.4, lambda: webbrowser.open(url)).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("Server stopped")


if __name__ == "__main__":
    main()
