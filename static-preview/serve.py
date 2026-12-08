"""Serve the packaged browser-local demo; Python 3, no dependencies."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent

class Preview(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        target = Path(self.translate_path(self.path))
        if not target.is_file() and not Path(urlsplit(self.path).path).suffix:
            self.path = '/index.html'
        super().do_GET()

if __name__ == '__main__':
    print('LightSpace local demo: http://127.0.0.1:4173/tour', flush=True)
    print('Browser-local samples only. Stop with Ctrl+C.', flush=True)
    try:
        ThreadingHTTPServer(('127.0.0.1', 4173), Preview).serve_forever()
    except KeyboardInterrupt:
        pass
