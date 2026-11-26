#!/usr/bin/env python3
"""
Project Cyclops — Local WoZ Server & Gemini 3.8 TTS Proxy
University of Fribourg · User Centered Design (HS26) · Vision & Cognition Lab

Provides:
1. Secure localhost origin (http://127.0.0.1:8080) required for Web Bluetooth.
2. Static file serving with Cache-Control: no-store.
3. Same-origin POST /api/gemini-tts proxy to Google Gemini Interactions API
   so browser requests never hit CORS restrictions.
4. GET /api/health endpoint for proxy capability discovery.
"""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import sys
import urllib.error
import urllib.request

HOST = "127.0.0.1"
PORT = int(os.environ.get("CYCLOPS_PORT", "8080"))
GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
BASE_DIR = os.path.dirname(os.path.abspath(__file__))


class CyclopsHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def _send_json(self, status_code: int, data: dict):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/health" or self.path.startswith("/api/health?"):
            self._send_json(200, {"ok": True, "proxy": True})
            return
        super().do_GET()

    def do_POST(self):
        if self.path != "/api/gemini-tts":
            self._send_json(404, {"error": "Unknown API endpoint"})
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(400, {"error": "Invalid Content-Length header"})
            return

        if content_length <= 0 or content_length > 2_000_000:
            self._send_json(400, {"error": "Invalid request body size"})
            return

        try:
            raw_body = self.rfile.read(content_length)
            req_json = json.loads(raw_body.decode("utf-8"))
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON body: {exc}"})
            return

        api_key = (req_json.get("apiKey") or "").strip()
        payload = req_json.get("payload")
        if not api_key:
            self._send_json(400, {"error": "Missing apiKey"})
            return
        if not isinstance(payload, dict):
            self._send_json(400, {"error": "Missing or invalid payload object"})
            return

        upstream_data = json.dumps(payload).encode("utf-8")
        upstream_req = urllib.request.Request(
            GEMINI_INTERACTIONS_URL,
            data=upstream_data,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": api_key,
            },
        )

        try:
            with urllib.request.urlopen(upstream_req, timeout=30) as resp:
                resp_bytes = resp.read()
                self.send_response(resp.status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(resp_bytes)))
                self.end_headers()
                self.wfile.write(resp_bytes)
        except urllib.error.HTTPError as http_err:
            err_bytes = http_err.read()
            self.send_response(http_err.code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(err_bytes)))
            self.end_headers()
            self.wfile.write(err_bytes)
        except urllib.error.URLError as url_err:
            self._send_json(502, {"error": f"Upstream network error: {url_err.reason}"})
        except Exception as exc:
            self._send_json(500, {"error": f"Proxy error: {exc}"})

    def log_message(self, format, *args):
        sys.stdout.write("[Cyclops Server] " + (format % args) + "\n")
        sys.stdout.flush()


def main():
    ThreadingHTTPServer.allow_reuse_address = True
    server = ThreadingHTTPServer((HOST, PORT), CyclopsHandler)
    print(f"Project Cyclops WoZ Platform running at http://{HOST}:{PORT}/")
    print(f"Serving directory: {BASE_DIR}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Project Cyclops server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
