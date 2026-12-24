"""HTTP helper: timeouts, retries with exponential backoff, per-host rate limiting. Standard library only."""
import json
import random
import threading
import time
import urllib.error
import urllib.request

UA = "crypto-time-machine/1.0"
RETRY = {408, 425, 429, 500, 502, 503, 504, 520, 522, 524}


class FetchError(RuntimeError):
    pass


class Limiter:
    """At most `n` request starts in any `per` second window."""

    def __init__(self, n, per):
        self.n, self.per, self.t, self.lock = n, per, [], threading.Lock()

    def wait(self):
        while True:
            with self.lock:
                now = time.monotonic()
                self.t = [x for x in self.t if now - x < self.per]
                if len(self.t) < self.n:
                    self.t.append(now)
                    return
                pause = self.per - (now - self.t[0])
            time.sleep(max(pause, 0.01))


LIMITS = {
    "community-api.coinmetrics.io": Limiter(8, 6.3),   # published limit: 10 per 6 s
    "coins.llama.fi": Limiter(12, 1.0),
    "api.exchange.coinbase.com": Limiter(7, 1.0),      # published limit: 10 per s
}


def get_json(url, tries=5, timeout=60, body=None):
    host = url.split("/")[2]
    last = None
    for attempt in range(tries):
        if host in LIMITS:
            LIMITS[host].wait()
        try:
            h = {"User-Agent": UA, "Accept": "application/json"}
            data = None
            if body is not None:
                data = json.dumps(body).encode()
                h["Content-Type"] = "application/json"
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h), timeout=timeout) as r:
                return json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            last = f"HTTP {e.code}"
            if e.code not in RETRY:
                break
            ra = e.headers.get("Retry-After") if e.headers else None
            if ra and ra.isdigit():
                time.sleep(min(int(ra), 60))
                continue
        except Exception as e:  # noqa: BLE001  network, timeout, bad JSON
            last = f"{type(e).__name__}: {e}"
        time.sleep(1.5 * 2 ** attempt + random.random())
    raise FetchError(f"{url.split('?')[0]}: {last}")
