"""Serves this folder at http://localhost:8010 (or the port given).

    python3 serve.py [port] [--phone]      --phone: also for other devices in the same Wi-Fi

Same as `python3 -m http.server`, but that one queues only 5 connections and
drops the rest, and a browser asks for more files than that at once.
"""
import errno, functools, http.server, os, socket, sys

class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128

class Handler(http.server.SimpleHTTPRequestHandler):
    def send_head(self):      # hidden files (.git, .DS_Store) stay hidden: with --phone the whole Wi-Fi can ask
        parts = os.path.relpath(self.translate_path(self.path), here).split(os.sep)
        if any(p.startswith('.') and p != '.' for p in parts):
            self.send_error(404)
            return None
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

args = [a for a in sys.argv[1:] if a != '--phone']
phone = '--phone' in sys.argv
port = int(args[0]) if args else 8010
here = os.path.dirname(os.path.abspath(__file__))
try:
    server = Server(('0.0.0.0' if phone else '127.0.0.1', port), functools.partial(Handler, directory=here))
except OSError as e:
    if e.errno != errno.EADDRINUSE:
        raise
    sys.exit(f'Port {port} is already in use. Generic Browser Racing Game may already be running: try http://localhost:{port}/play.html\n'
             f"To use another port: python3 serve.py {port + 1}{' --phone' if phone else ''}")
print(f'Generic Browser Racing Game: http://localhost:{port}/play.html (the game), http://localhost:{port} (the page about it)', flush=True)
if phone:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:      # sends nothing: only asks which address faces the network
        try: s.connect(('192.0.2.1', 9)); ip = s.getsockname()[0]
        except OSError: ip = None
    print(f'On your phone, in the same Wi-Fi: http://{ip}:{port}/play.html' if ip else 'No network found for the phone.', flush=True)
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
