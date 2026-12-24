"""Check every "On this day" event against its own source page, then write data/events.json.
Each line of docs/events_source.txt: MM-DD|year|text|url|date pattern|more patterns. All patterns ("~" means or) must appear on
the page, within 700 characters of each other. A pattern "block:N" means: read the
timestamp of Bitcoin block N and compare its UTC date. An event that fails is left out."""
import datetime as dt
import html
import json
import os
import re
import sys
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def get(q):
    r = urllib.request.Request(q, headers={"User-Agent": "crypto-time-machine/1.0 (event check)"})
    return urllib.request.urlopen(r, timeout=40).read().decode("utf8", "replace")


def fetch_all(urls):
    """Wikipedia pages in one batched API call (wikitext), everything else one by one."""
    out = {}
    wiki = {urllib.parse.unquote(u.split("/wiki/")[1]).replace("_", " "): u for u in urls if "wikipedia.org/wiki/" in u}
    q = json.loads(get("https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main"
                       "&redirects=1&format=json&formatversion=2&titles=" + urllib.parse.quote("|".join(wiki))))["query"]
    back = {}
    for r in q.get("normalized", []) + q.get("redirects", []):
        back[r["to"]] = back.get(r["from"], r["from"])
    for p in q["pages"]:
        text = p["revisions"][0]["slots"]["main"]["content"] if "revisions" in p else ""
        text = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", text).replace("&nbsp;", " ").replace("''", "")
        u = wiki.get(p["title"]) or wiki.get(back.get(p["title"], ""))
        out[u] = (re.sub(r"\s+", " ", text), "")
    for u in urls:
        if u in out:
            continue
        try:
            t = get(u)
            if "<html" in t[:3000].lower():
                t = html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"(?s)<(script|style).*?</\1>", " ", t)))
            out[u] = (re.sub(r"\s+", " ", t), "")
        except Exception as e:  # noqa: BLE001
            out[u] = ("", str(e))
    return out

def ok(text, pats):
    for m in re.finditer(pats[0], text):
        w = text[max(0, m.start() - 700): m.end() + 700]
        if all(re.search(p, w, re.I) for p in pats[1:] if p):
            return w
    return None


rows = [l.rstrip("\n").split("|") for l in open(os.path.join(ROOT, "docs/events_source.txt"), encoding="utf8") if l.strip()]
pages = fetch_all(list(dict.fromkeys(r[3] for r in rows if not r[4].startswith("block:"))))
out, bad = [], []
for md, y, text, url, *p in rows:
    if p[0].startswith("block:"):
        h = get("https://mempool.space/api/block-height/" + p[0][6:])
        ts = json.loads(get("https://mempool.space/api/block/" + h))["timestamp"]
        w = dt.datetime.fromtimestamp(ts, dt.timezone.utc).strftime("%Y-%m-%d") == f"{y}-{md}"
        url = "https://mempool.space/block/" + h
    else:
        w = ok(pages[url][0], [x.replace("~", "|") for x in p])
    if w:
        out.append({"md": md, "y": int(y), "text": text, "url": url.replace("raw.githubusercontent.com/ava-labs/avalanchego/master", "github.com/ava-labs/avalanchego/blob/master")})
    else:
        bad.append((md, y, text[:50], url))
    if "-v" in sys.argv:
        print(md, y, "OK" if w else "FAIL")
print(len(out), "verified,", len(bad), "left out")
for b in bad:
    print("  left out", b)
json.dump(out, open(os.path.join(ROOT, "data/events.json"), "w", encoding="utf8", newline="\n"), indent=1, ensure_ascii=False)
