"""Build the encrypted Google Ads Control Board report (hub report id: google-ads-board).

The page is a view-only copy of the live board that Simar runs in Claude. Campaign plans, keywords and account
numbers are private, and this repo is public, so neither the page source nor the data is stored here: both come from
a local folder, and only the encrypted output is committed. See tools/google_ads_board_REFRESH.md.

Usage:
  python3 tools/google_ads_board.py SRC_DIR --html OUT.html      # plain preview, no key, no status
  GOOGLE_ADS_BOARD_KEY=... python3 tools/google_ads_board.py SRC_DIR
SRC_DIR holds index.html, plan.js, steps.js, tiles.js, app.js, snap.json (raw rows) and state.json ({url, app, run, change}).
"""
import argparse, base64, datetime as dt, gzip, json, os, re, subprocess, sys
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS, RDIR, RID = os.path.join(ROOT, "tools"), os.path.join(ROOT, "r"), "google-ads-board"
TZ, NET, FEE = ZoneInfo("Australia/Melbourne"), 0.75 / 1.1, 155 / 7  # same profit formula as google_scorecard.py
js = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def head(raw, state):
    """The data script at the start of the page."""
    return "".join(f"window.{k}={js(v)};" for k, v in (("SNAP", raw), ("HUB", state["url"]), ("APP", state["app"]), ("RUNS", state["run"]), ("CHG", state["change"])))


def tile(raw, state):
    """Front tile: last 30 full days, website sales only."""
    at = dt.datetime.fromisoformat(raw["daily"]["at"].replace("Z", "+00:00")).astimezone(TZ)
    end = at.date() - dt.timedelta(days=1)
    a, b = str(end - dt.timedelta(days=29)), str(end)
    skip = {c["id"] for c in raw["camp"]["rows"] if re.search(r"non\s?-?trac|call campaign", c["name"], re.I)}
    spend = sum(r[2] for r in raw["daily"]["rows"] if a <= r[0] <= b and r[1] not in skip)
    rev = sum(r[3] for r in raw["shopd"]["rows"] if a <= r[0] <= b and r[1] not in skip)
    profit, roas = rev * NET - spend - FEE * 30, rev / spend if spend else 0
    money = lambda v: ("-" if v < 0 else "") + f"${abs(v):,.0f}"
    live = sum(1 for r in state["run"].values() if r.get("st") == "live")
    return dict(updated=at.strftime("%d %b %Y, %H:%M"),
                stats=[[f"{roas:.1f}x", "ROAS, 30 days"], [money(spend), "spend"], [money(rev), "website sales by UTM"], [money(profit), "profit after expert fee"]],
                signal=dict(code="up" if profit > 0 else "hold" if roas >= 1.5 else "down", label=f"ROAS {roas:.1f}x",
                            reason=f"{live} Simar AI setup campaigns live." if live else "Simar AI setup campaigns are ready, none live yet."))


def key():
    k = base64.b64decode(os.environ.get("GOOGLE_ADS_BOARD_KEY", "").strip() or "")
    if len(k) != 32:
        sys.exit("GOOGLE_ADS_BOARD_KEY is missing or not a 32-byte AES key")
    return k


def publish(page, raw, state):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    k, meta = key(), tile(raw, state)
    for name, payload in ((f"{RID}.bin", page), (f"{RID}.meta.bin", json.dumps(meta))):
        iv = os.urandom(12)
        with open(os.path.join(RDIR, name), "wb") as f:
            f.write(iv + AESGCM(k).encrypt(iv, gzip.compress(payload.encode("utf-8"), 9), None))
    subprocess.run([sys.executable, os.path.join(TOOLS, "status.py"), RDIR, RID, "ok"], check=True)
    print("wrote r/google-ads-board.bin, r/google-ads-board.meta.bin")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("--html")
    args = ap.parse_args()
    read = lambda n: open(os.path.join(args.src, n), encoding="utf-8").read()
    raw, state = json.loads(read("snap.json")), json.loads(read("state.json"))
    page = re.sub(r'(<script src="[a-z]+\.js"></script>)+',
                  lambda _: "".join(f"<script>{s}</script>" for s in (head(raw, state), read("plan.js"), read("steps.js"), read("tiles.js"), read("app.js"))), read("index.html"))
    if 'script src="plan.js"' in page:
        sys.exit("the page scripts were not put in")
    if args.html:
        open(args.html, "w", encoding="utf-8").write(page)
        print("wrote", args.html)
    else:
        publish(page, raw, state)
