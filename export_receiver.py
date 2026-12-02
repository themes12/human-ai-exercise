from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import unquote
import json,sys

ROOT=Path(__file__).parent/'exports'/(sys.argv[1] if len(sys.argv)>1 else 'quickdraw-all')
ROOT.mkdir(parents=True,exist_ok=True)
class Handler(BaseHTTPRequestHandler):
    def cors(self):
        self.send_header('Access-Control-Allow-Origin','http://127.0.0.1:5173')
        self.send_header('Access-Control-Allow-Headers','Content-Type')
        self.send_header('Access-Control-Allow-Methods','POST, OPTIONS, GET')
    def do_OPTIONS(self):
        self.send_response(204);self.cors();self.end_headers()
    def do_GET(self):
        self.send_response(200);self.cors();self.end_headers();self.wfile.write(b'Export receiver ready')
    def do_POST(self):
        relative=unquote(self.path.lstrip('/'))
        target=(ROOT/relative).resolve()
        if not target.is_relative_to(ROOT.resolve()):self.send_error(400);return
        data=self.rfile.read(int(self.headers['Content-Length']))
        target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data)
        self.send_response(200);self.cors();self.end_headers();self.wfile.write(b'OK')
        if relative in ['progress.json','manifest.json','error.json']:print(relative,data[:600].decode(),flush=True)
    def log_message(self,*args):pass
port=int(sys.argv[2]) if len(sys.argv)>2 else 5174
print(f'Export receiver ready on 127.0.0.1:{port}',flush=True)
ThreadingHTTPServer(('127.0.0.1',port),Handler).serve_forever()
