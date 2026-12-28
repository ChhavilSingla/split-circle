"""Local single-user storage. Never expose this server to the internet."""
import json
import sqlite3
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FILES = {'/': ('index.html','text/html'), '/style.css': ('style.css','text/css'),
         '/app.js': ('app.js','text/javascript'), '/logic.js': ('logic.js','text/javascript')}

for name in ('mobile.js','cloud.js','sw.js','icon-192.png','icon-512.png','manifest.webmanifest'):
    mime = {'js':'text/javascript','png':'image/png','webmanifest':'application/manifest+json'}
    FILES['/'+name] = (name,mime[name.split('.')[-1]])

class Handler(BaseHTTPRequestHandler):
    def send(self, data, mime='application/json'):
        self.send_response(200)
        self.send_header('Content-Type', mime + '; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.headers.get('Host') != '127.0.0.1:8080':
            return self.send_error(403)
        if self.path == '/api/state':
            row = db.execute('SELECT body FROM snapshot WHERE id=1').fetchone()
            return self.send((row[0] if row else 'null').encode())
        asset = self.path.partition('?')[0]
        if asset not in FILES:
            return self.send_error(404)
        name, mime = FILES[asset]
        self.send((ROOT / name).read_bytes(), mime)

    def do_POST(self):
        if (self.path != '/api/state' or self.headers.get('Host') != '127.0.0.1:8080'
                or self.headers.get('Origin') != 'http://127.0.0.1:8080'
                or self.headers.get('Content-Type') != 'application/json'):
            return self.send_error(403)
        try:
            size = int(self.headers['Content-Length'])
            if not 0 < size <= 1000000:
                return self.send_error(413)
            obj = json.loads(self.rfile.read(size))
            if not isinstance(obj, list):
                return self.send_error(400)
        except (ValueError, TypeError):
            return self.send_error(400)
        with db:
            db.execute('INSERT OR REPLACE INTO snapshot VALUES (1,?)', (json.dumps(obj),))
        self.send(b'true')

if __name__ == '__main__':
    db = sqlite3.connect(ROOT / 'data.sqlite')
    db.execute('CREATE TABLE IF NOT EXISTS snapshot(id INTEGER PRIMARY KEY, body TEXT NOT NULL)')
    HTTPServer(('127.0.0.1', 8080), Handler).serve_forever()
