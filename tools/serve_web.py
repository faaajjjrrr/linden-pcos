import functools
import http.server
import socketserver

DIST = r"c:\Users\KAMRAN\OneDrive\Desktop\AI\linden-pcos\dist-web"

class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

handler = functools.partial(NoCacheHandler, directory=DIST)
socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("127.0.0.1", 8088), handler) as httpd:
    print("Serving Linden (no-cache) on http://127.0.0.1:8088", flush=True)
    httpd.serve_forever()
