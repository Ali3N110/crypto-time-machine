"""Independent check of the Avalanche tokens that only DefiLlama prices.

Two paths, neither uses DefiLlama:
  A  reserves of the token's WAVAX pool read from an archive node at the last block of random days, times the
     Coin Metrics AVAX close (sAVAX: the staking contract's own exchange rate instead of a pool)
  B  GeckoTerminal daily candles of the deepest pool for the last 180 days
Token addresses come from CoinGecko by coin id, never by symbol. Writes the result into data/validation.json."""
import concurrent.futures as cf
import datetime as dt
import json
import math
import os
import random
import statistics as st
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_data import DATA, ROOT, S, dump, load, series  # noqa: E402

RPC = "https://api.avax.network/ext/bc/C/rpc"
WAVAX = "0xb31f66aa3c1e785363f0875a1b74e27b85fd66c7"
FACTORIES = {"Pangolin": "0xefa94de7a4656d787667c749f7e1223d71e9fd88", "Trader Joe": "0x9ad6c38be94206ca50bb0d90783181662f0cfa10",
             "Arena": "0xf16784dcaf838a3e16bef7711a62d12413c39bd1"}
from tm.net import LIMITS, Limiter  # noqa: E402
LIMITS["api.avax.network"] = Limiter(6, 1.0)
LIMITS["api.geckoterminal.com"] = Limiter(1, 6)


def rpc(m, p):
    j = S.get_json(RPC, body={"jsonrpc": "2.0", "id": 1, "method": m, "params": p})
    if "error" in j:
        raise ValueError(j["error"].get("message"))
    return j["result"]


def call(to, data, block="latest"):
    return rpc("eth_call", [{"to": to, "data": data}, block if block == "latest" else hex(block)])


def word(a):
    return a.lower().replace("0x", "").rjust(64, "0")


def last_block_of(day, head):
    """Binary search for the last block with timestamp < 00:00 UTC of the next day."""
    t = S.day_ts(S.add(day, 1))
    lo, hi = 1, head
    while lo < hi:
        m = (lo + hi + 1) // 2
        if int(rpc("eth_getBlockByNumber", [hex(m), False])["timestamp"], 16) < t:
            lo = m
        else:
            hi = m - 1
    return lo


def gecko(coin, addr, px):
    pools = S.get_json(f"https://api.geckoterminal.com/api/v2/networks/avax/tokens/{addr}/pools?page=1")["data"]
    p = pools[0]["attributes"]
    o = S.get_json(f"https://api.geckoterminal.com/api/v2/networks/avax/pools/{p['address']}/ohlcv/day?limit=180&currency=usd&token={addr}")
    e = [abs(math.log(r[4] / px[S.ts_day(r[0])])) for r in o["data"]["attributes"]["ohlcv_list"] if px.get(S.ts_day(r[0]))]
    return {"pool": p["name"], "days": len(e), "median_diff_pct": round(100 * st.median(e), 2), "within_10pct": round(100 * sum(x <= .1 for x in e) / len(e), 1)}


def main():
    # optional: --only a,b   and a JSON file {date: first block of the date} that saves the block searches
    only = sys.argv[sys.argv.index("--only") + 1].split(",") if "--only" in sys.argv else None
    files = [a for a in sys.argv[1:] if a.endswith(".json")]
    boundaries = json.load(open(files[0])) if files else {}
    reg = [c for c in load("registry.json")["coins"] if c["src"] == "DefiLlama" and c["group"] == "avalanche" and (not only or c["id"] in only)]
    plat = {x["id"]: x["platforms"].get("avalanche") for x in S.get_json("https://api.coingecko.com/api/v3/coins/list?include_platform=true")}
    avax = series(load("coins/avax.json"))
    head = int(rpc("eth_blockNumber", []), 16)
    rnd, res = random.Random(20261224), {}
    blocks = {}

    def block(d):
        k = S.add(d, 1)
        if k in boundaries:
            v = boundaries[k]
            return (v if isinstance(v, int) else v[0]) - 1
        if d not in blocks:
            blocks[d] = last_block_of(d, head)
        return blocks[d]

    def one(c):
        addr, px = plat.get(c["srcId"]), series(load(f"coins/{c['id']}.json"))
        if not addr:
            return c["id"], {"error": "no Avalanche contract for this id"}
        out = {"contract": addr}
        days = rnd_days[c["id"]]
        rows = []
        if c["id"] == "savax":
            for d in days:
                rate = int(call(addr, "0x4a36d6c1" + hex(10 ** 18)[2:].rjust(64, "0"), block(d)), 16) / 1e18
                rows.append((d, px[d], rate * avax[d]))
            out["method"] = "staking contract rate x AVAX close"
        else:
            pairs = {}
            for n, f in FACTORIES.items():
                p = "0x" + call(f, "0xe6a43905" + word(addr) + word(WAVAX))[-40:]
                if int(p, 16):
                    pairs[n] = p
            dec = int(call(addr, "0x313ce567"), 16)
            for d in days:
                best = None
                for n, p in pairs.items():
                    try:
                        h = call(p, "0x0902f1ac", block(d))
                    except ValueError:
                        continue
                    if len(h) < 130:
                        continue
                    a, b = int(h[2:66], 16), int(h[66:130], 16)
                    tok, wav = (a, b) if int(addr, 16) < int(WAVAX, 16) else (b, a)
                    if tok and wav and (best is None or wav > best[1]):
                        best = (wav / 1e18 / (tok / 10 ** dec) * avax[d], wav)
                if best and best[1] >= 200e18:  # pools under 200 AVAX are too small to be a price source
                    rows.append((d, px[d], best[0]))
            out["method"] = "deepest WAVAX pool reserves x AVAX close (" + ", ".join(pairs) + ")"
        e = [abs(math.log(a / b)) for _, a, b in rows]
        out["onchain_days"] = len(e)
        if e:
            w = max(rows, key=lambda r: abs(math.log(r[1] / r[2])))
            out.update(median_diff_pct=round(100 * st.median(e), 2), within_10pct=round(100 * sum(x <= .1 for x in e) / len(e), 1),
                       worst={"date": w[0], "site": w[1], "onchain": round(w[2], 8)})
        return c["id"], out
    rnd_days = {c["id"]: sorted(rnd.sample([d for d in series(load(f"coins/{c['id']}.json")) if d in avax], 24)) for c in reg}
    with cf.ThreadPoolExecutor(5) as ex:
        fut = {c["id"]: ex.submit(one, c) for c in reg}
        for c in reg:
            a = plat.get(c["srcId"])
            try:
                g = gecko(c["id"], a, series(load(f"coins/{c['id']}.json"))) if a else None
            except Exception as e:  # noqa: BLE001  report it, do not hide the on-chain result
                g = {"error": str(e)[-60:]}
            i, o = fut[c["id"]].result()
            o["geckoterminal"] = g
            res[i] = o
            print(i, json.dumps(o), flush=True)
    v = load("validation.json")
    v["onchain"] = {"date": dt.date.today().isoformat(), "coins": {**((v.get("onchain") or {}).get("coins") or {}), **res}}
    dump("validation.json", v, indent=1)


if __name__ == "__main__":
    main()
