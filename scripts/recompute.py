"""Skeptical review: recompute random coin and date results with separate code and compare them with the page's maths.

Side A: assets/core.js on the published files, run by tests/calc.mjs in Node.
Side B: this file. It downloads the histories again from the sources and does every sum its own way, in Python,
        with calendar dates instead of day numbers. It shares no code with the page or the build.
Only the list of withheld days and the per-coin start and end dates are taken from the project.

  python scripts/recompute.py [--n 300] [--seed 1] [--write]"""
import datetime as dt
import json
import os
import random
import statistics
import subprocess
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
arg = lambda k, d: type(d)(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d  # noqa: E731
D = dt.date
EDGE = [("btc", "02-29", False), ("btc", "02-29", True), ("eth", "02-29", False), ("avax", "02-29", True), ("avax", "09-23", False), ("avax", "09-22", False),
        ("avax", "12-24", False), ("btc", "12-23", False), ("btc", "12-31", False), ("btc", "01-01", False), ("eth", "01-01", False), ("sol", "12-31", False),
        ("luna2", "05-28", False), ("lunc", "05-13", False), ("lunc", "12-24", False), ("spell", "12-24", False), ("ftt", "11-09", False), ("ilv", "12-24", False),
        ("coq", "12-24", False), ("arena", "11-25", False), ("btc", "07-18", False), ("sun", "06-14", False), ("matic", "10-13", False), ("ftm", "03-01", False)]


def fetch(u):
    for k in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=60) as r:
                return json.load(r)
        except Exception:  # noqa: BLE001
            time.sleep(2 + 2 * k)
    raise SystemExit("source not reachable: " + u[:80])


def day(ts):
    return (dt.datetime(1970, 1, 1) + dt.timedelta(seconds=ts)).date()


def history(c):
    if c["src"] == "Coin Metrics":
        out, u = {}, f"https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets={c['srcId']}&metrics=PriceUSD&frequency=1d&page_size=10000"
        while u:
            j = fetch(u)
            out.update({D.fromisoformat(r["time"][:10]): float(r["PriceUSD"]) for r in j["data"] if r.get("PriceUSD")})
            u = j.get("next_page_url")
            time.sleep(.65)
        return out
    out, t = {}, int(dt.datetime.fromisoformat(c["first"] + "T00:00:00+00:00").timestamp()) + 86400
    while t < time.time():                      # the point at 00:00 UTC closes the day before
        for p in fetch(f"https://coins.llama.fi/chart/{c['llamaId']}?start={t}&span=400&period=1d")["coins"].get(c["llamaId"], {}).get("prices", []):
            near = round(p["timestamp"] / 86400) * 86400
            if abs(p["timestamp"] - near) <= 1800:
                out[day(near) - dt.timedelta(1)] = p["price"]
        t += 400 * 86400
    return out


def on(md, y, feb28):
    if md == "02-29" and not (y % 400 == 0 or (y % 4 == 0 and y % 100)):
        return D(y, 2, 28) if feb28 else None
    return D(y, int(md[:2]), int(md[3:]))


def mine(h, btc, md, feb28, asof):
    end = max(h)
    ys = [y for y in range(min(h).year, end.year + 1) if on(md, y, feb28) and min(h) <= on(md, y, feb28) <= end]
    px = {y: h.get(on(md, y, feb28)) for y in ys}
    step = 4 if md == "02-29" and not feb28 else 1
    rows = []
    for y in ys:
        p, q = px[y], px.get(y - step)
        rows.append({"y": y, "p": p, "chg": (p - q) / q if p and q else None, "fromAth": p / max(v for d, v in h.items() if d <= on(md, y, feb28)) - 1 if p else None})
    chg = [r["chg"] for r in rows if r["chg"] is not None]
    val = {y: 100 / px[y] * h[end] for y in ys if px[y] and on(md, y, feb28) < end}
    b = {"value": sum(val.values()), "invested": 100 * len(val), "median": statistics.median(val.values()), "mean": statistics.fmean(val.values()),
         "best": max(val, key=val.get), "worst": min(val, key=val.get), "wins": sum(v > 100 for v in val.values())} if val else None
    nxt = []
    for y in val:
        e = on(md, y, feb28) + dt.timedelta(90)
        nxt.append([y, e <= end, 100 * h[e] / px[y] if e <= end and h.get(e) else None])
    moves = [h[on(md, y, False) + dt.timedelta(30)] / h[on(md, y, False)] - 1 for y in range(min(h).year, end.year + 1)
             if on(md, y, False) and h.get(on(md, y, False)) and h.get(on(md, y, False) + dt.timedelta(30))]
    both = [y for y in ys if px[y] and btc.get(on(md, y, feb28))]
    a23 = h.get(on(md, 2023, False)) if on(md, 2023, False) else None
    return {"rows": rows, "moves": {"n": len(chg), "up": sum(c > 0 for c in chg), "down": sum(c < 0 for c in chg)}, "bought": b, "next90": nxt,
            "heat": {"n": len(moves), "med": statistics.median(moves) if len(moves) >= 5 else None},
            "vsBtc": {"start": both[0], "now": h[end] / px[both[0]], "pts": [[y, px[y] / px[both[0]]] for y in ys if y >= both[0] and px[y]]} if both else None,
            "mult": h[end] / a23 if a23 and end == asof else None, "inBtc": {y: px[y] / btc[on(md, y, feb28)] for y in both}}


def main():
    reg = {c["id"]: c for c in json.load(open(os.path.join(ROOT, "data/registry.json"), encoding="utf8"))["coins"]}
    ov = json.load(open(os.path.join(ROOT, "scripts/overrides.json"), encoding="utf8"))
    rnd = random.Random(arg("--seed", 1))
    pool = [i for i in reg if i != "btc"]
    coins = rnd.sample(pool, 45)
    young = [i for i in reg if reg[i]["first"] >= "2025-06-01"][:4]
    ask = [{"id": i, "md": m, "feb28": f} for i, m, f in EDGE if i in reg] + [{"id": i, "md": m, "feb28": False} for i in young for m in ("12-24", reg[i]["first"][5:])]
    while len(ask) < arg("--n", 300):
        i = rnd.choice(coins + ["btc", "avax"])
        d = D(2024, 1, 1) + dt.timedelta(rnd.randrange(366))
        if (d.strftime("%m-%d")) != "02-29":
            ask.append({"id": i, "md": d.strftime("%m-%d"), "feb28": False})
    asof = D.fromisoformat(json.load(open(os.path.join(ROOT, "data/last.json"), encoding="utf8"))["asOf"])
    a = json.loads(subprocess.run(["node", os.path.join(ROOT, "tests/calc.mjs")], input=json.dumps(ask), capture_output=True, text=True, check=True).stdout)
    hist = {}
    for i in sorted({x["id"] for x in ask} | {"btc"}):
        f = json.load(open(os.path.join(ROOT, f"data/coins/{i}.json"), encoding="utf8"))
        s, held = D.fromisoformat(f["start"]), {D.fromisoformat(f["start"]) + dt.timedelta(k) for k in f.get("w", [])}
        hist[i] = {d: p for d, p in history(reg[i]).items() if s <= d <= min(asof, D.fromisoformat(ov.get(i, {}).get("end", "2999-01-01"))) and d not in held and p > 0}
    bad, n = [], 0

    def same(tag, x, y):
        nonlocal n
        n += 1
        if (x is None) != (y is None) or (x is not None and abs(x - y) > 2e-6 * max(1e-12, abs(y)) + (1e-6 if tag[-1] in ("chg", "fromAth", "heat") else 0) + 1e-15):
            bad.append((*tag, x, y))
    for q, r in zip(ask, a):
        i, md = q["id"], q["md"]
        m, t = mine(hist[i], hist["btc"], md, q["feb28"], asof), (i, md)
        same((*t, "years"), len(r["rows"]), len(m["rows"]))
        for x, y in zip(r["rows"], m["rows"]):
            for k in ("y", "p", "chg", "fromAth"):
                same((*t, y["y"], k), x.get(k), y[k])
        for k in ("n", "up", "down"):
            same((*t, "moves " + k), r["moves"][k], m["moves"][k])
        if m["moves"]["n"] > 1 and m["moves"]["up"] != m["moves"]["down"]:      # the sentence itself
            hi = m["moves"]["up"] > m["moves"]["down"]
            k = max(m["moves"]["up"], m["moves"]["down"])
            ok = (" higher " if hi else " lower ") in r["head"] and (f"in {k} of {m['moves']['n']} years" in r["head"] or f"in all {k} years" in r["head"])
            same((*t, "headline: " + r["head"]), int(ok), 1)
        same((*t, "bought"), r["bought"] and 1, m["bought"] and 1)
        for k in m["bought"] or {}:
            same((*t, "bought " + k), r["bought"][k], m["bought"][k])
        same((*t, "next90 lines"), len(r["next90"]), len(m["next90"]))
        for x, y in zip(r["next90"], m["next90"]):
            same((*t, y[0], "next90 done"), int(x[1]), int(y[1]))
            same((*t, y[0], "next90"), x[2], y[2])
        same((*t, "heat n"), r["heat"]["n"], m["heat"]["n"])
        same((*t, "heat"), r["heat"]["med"], m["heat"]["med"])
        same((*t, "leaderboard multiple since 2023"), r["mult"], m["mult"])
        if m["vsBtc"]:
            same((*t, "compare start"), r["vsBtc"]["start"], m["vsBtc"]["start"])
            same((*t, "compare now"), r["vsBtc"]["now"], m["vsBtc"]["now"])
            for x, y in zip(r["vsBtc"]["pts"], m["vsBtc"]["pts"]):
                same((*t, y[0], "compare"), x[1], y[1])
        for y, p in r["inBtc"] or []:
            same((*t, y, "in BTC"), p, m["inBtc"].get(y))
    print(f"{len(ask)} coin and date results, {len(hist)} coins, {n:,} numbers compared, {len(bad)} mismatches")
    for b in bad[:25]:
        print("  ", b)
    if "--write" in sys.argv and not bad:
        p = os.path.join(ROOT, "data/validation.json")
        v = json.load(open(p, encoding="utf8"))
        v["recompute"] = {"date": D.today().isoformat(), "results": len(ask), "coins": len(hist), "numbers": n, "mismatches": 0, "tolerance": "2 parts per million",
                          "how": "scripts/recompute.py downloads the histories again and repeats the page's maths in separate Python code"}
        with open(p, "w", encoding="utf8", newline="\n") as f:
            f.write(json.dumps(v, ensure_ascii=False, indent=1) + "\n")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
