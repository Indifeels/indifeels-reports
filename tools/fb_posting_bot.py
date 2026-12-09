"""Build the encrypted Indifeels Facebook Posting Bot report (admin-only).
Data lives in tools/fb_posting_bot_data.json (updated after each posting day).
Usage:
  python3 tools/fb_posting_bot.py --html out.html        # preview only
  FB_POSTING_BOT_KEY=... python3 tools/fb_posting_bot.py  # encrypt + write r/ files
"""
import base64, datetime as dt, gzip, json, os, subprocess, sys
from zoneinfo import ZoneInfo
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS, RDIR, RID = os.path.join(ROOT, "tools"), os.path.join(ROOT, "r"), "fb-posting-bot"
D = json.load(open(os.path.join(TOOLS, "fb_posting_bot_data.json"), encoding="utf-8"))
sys.path.insert(0, TOOLS)
from fb_posting_bot_history import one_row_per_date
D["history"] = one_row_per_date(D.get("history", []))
D.setdefault("refreshed_at", dt.datetime.now(ZoneInfo("Australia/Melbourne")).strftime("%d %b %Y, %H:%M"))
tpl = open(os.path.join(TOOLS, "fb_posting_bot_template.html"), encoding="utf-8").read().replace("__DATA__", json.dumps(D, separators=(",", ":"), ensure_ascii=False).replace("</", "<\\/"))
PRE = ('<!doctype html><html lang="en"><head><meta charset="utf-8">'
       '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>html,body{margin:0}</style>')
page = PRE + tpl + "</html>"
if len(sys.argv) > 2 and sys.argv[1] == "--html":
    open(sys.argv[2], "w", encoding="utf-8").write(page); print("wrote", sys.argv[2]); sys.exit(0)
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
k = base64.b64decode(os.environ.get("FB_POSTING_BOT_KEY", ""))
if len(k) != 32: sys.exit("FB_POSTING_BOT_KEY is missing or not a 32-byte AES key")
def enc(payload):
    iv = os.urandom(12); return iv + AESGCM(k).encrypt(iv, gzip.compress(payload, 9), None)
live = sum(1 for g in D["groups"] if g["result"] == "Y"); pend = sum(1 for g in D["groups"] if g["result"] and g["result"] != "Y")
now = dt.datetime.now(ZoneInfo("Australia/Melbourne"))
meta = dict(updated=now.strftime("%d %b %Y, %H:%M"),
            stats=[[str(len(D["groups"])), "groups planned"], [str(live), "live"], [str(pend), "pending/blocked"], ["R%d" % D["round"], "round"]],
            signal=dict(code="hold", label="WAITING" if not D["approved"] else "RUNNING", reason="Every post batch needs your approval."))
os.makedirs(RDIR, exist_ok=True)
open(os.path.join(RDIR, RID + ".bin"), "wb").write(enc(page.encode("utf-8")))
open(os.path.join(RDIR, RID + ".meta.bin"), "wb").write(enc(json.dumps(meta).encode("utf-8")))
subprocess.run([sys.executable, os.path.join(TOOLS, "status.py"), RDIR, RID, "ok"], check=True)
print("wrote", RID)
