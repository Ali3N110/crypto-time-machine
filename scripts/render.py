"""Open the page in headless Chrome.

  python scripts/render.py check    load several views and fail if a section is missing or an error text shows
  python scripts/render.py cards    draw cards/avax-today.png and cards/btc-today.png (1600x900)
  python scripts/render.py og       draw og.png (1200x630)"""
import concurrent.futures as cf
import functools
import html
import http.server
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VIEWS = ["?all=1", "?all=1&c=btc&d=12-24&log=1&hz=365", "?all=1&c=btc&d=02-29", "?all=1&c=luna2&d=05-28&u=avax", "?all=1&c=avax&o=eid-al-fitr&d=03-20", "?all=1&c=sol&d=01-01&vs=avax,btc,eth&from=2022&n=3&g=avalanche"]
PARTS = ["year by year", "If you bought $100", "Compare coins from", "days after", "every calendar day", "Best and worst since", "Avalanche on", "Guess the year", "hard checks passed"]
ERRORS = ["could not be", "Loading prices", "NaN", "undefined", "Infinity"]


def chrome():
    for n in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome", "msedge"):
        if shutil.which(n):
            return shutil.which(n)
    for p in (r"C:\Program Files\Google\Chrome\Application\chrome.exe", r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"):
        if os.path.exists(p):
            return p
    raise SystemExit("no Chrome found")


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def run(url, *args):
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as t:
        return subprocess.run([chrome(), "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={t}", "--virtual-time-budget=15000", *args, url],
                              capture_output=True, timeout=120).stdout.decode("utf8", "replace")


def main():
    http.server.ThreadingHTTPServer.request_queue_size = 128      # three browsers open many connections at once
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base, bad = f"http://127.0.0.1:{srv.server_port}/", 0
    if "check" in sys.argv:
        def view(v):
            dom = run(base + v, "--dump-dom", "--window-size=1280,900")
            text = html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"(?s)<(script|style|noscript).*?</\1>", " ", dom)))).replace("\u00a0", " ")
            miss = [p for p in PARTS if p not in text]
            err = [e for e in ERRORS if e in text]
            return v, miss, err, len(re.findall(r'class="card', dom))
        with cf.ThreadPoolExecutor(3) as ex:
            for v, miss, err, n in ex.map(view, VIEWS):
                ok = not miss and not err and n
                bad += not ok
                print("ok  " if ok else "FAIL", v, f"{n} year cards", "missing " + str(miss) if miss else "", "error text " + str(err) if err else "")
    for name, url, size in ([("cards/avax-today.png", "card.html?c=avax", "1600,900"), ("cards/btc-today.png", "card.html?c=btc", "1600,900")] if "cards" in sys.argv else []) + (
            [("og.png", "card.html?c=avax&d=12-24&og=1", "1200,630")] if "og" in sys.argv else []):
        p = os.path.join(ROOT, name)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        run(base + url, f"--screenshot={p}", f"--window-size={size}", "--force-device-scale-factor=1")
        ok = os.path.exists(p) and os.path.getsize(p) > 60_000      # a blank page is far smaller
        bad += not ok
        print("ok  " if ok else "FAIL", name, os.path.getsize(p) if os.path.exists(p) else 0, "bytes")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
