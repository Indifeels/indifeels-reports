"""Refresh live numbers in tools/fb_posting_bot_data.json for the Facebook Posting Bot.
Sessions per group code: GA4 via Windsor (utm_campaign fb_groups_<code>).
Orders per group code: Shopify order journey UTM (utm_campaign fb_groups_<code>).
Also rebuilds the daily history totals and stamps refreshed_at (Melbourne time).
Env: WINDSOR_API_KEY, SHOPIFY_TOKEN, SHOPIFY_SHOP
"""
import datetime as dt, json, os, re, sys, time, urllib.parse, urllib.request
from zoneinfo import ZoneInfo
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from website_link_tracking import ACCOUNT as GA4_ACCOUNT
from fb_posting_bot_history import one_row_per_date

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fb_posting_bot_data.json")
D = json.load(open(PATH, encoding="utf-8"))
D["history"] = one_row_per_date(D.get("history", []))
now = dt.datetime.now(ZoneInfo("Australia/Melbourne"))
KEY = os.environ["WINDSOR_API_KEY"]
codes = {g["code"] for g in D["groups"] + D.get("more", [])}
start = min([g["live"] for g in D["groups"] + D.get("more", []) if g.get("live")] + [h["date"] for h in D.get("history", [])] + [now.date().isoformat()])
CAMP = re.compile(r"fb_groups_([a-z0-9]+)", re.I)

# ---- GA4 sessions by campaign code and day
p = urllib.parse.urlencode({"api_key": KEY, "date_from": start, "date_to": now.date().isoformat(),
                            "fields": "date,session_manual_campaign_name,session_manual_ad_content,country,sessions", "select_accounts": GA4_ACCOUNT})
rows = None
for i in range(3):
    try:
        with urllib.request.urlopen("https://connectors.windsor.ai/googleanalytics4?" + p, timeout=240) as r:
            x = json.load(r)
        rows = x.get("data", x) if isinstance(x, dict) else x
        break
    except Exception as e:
        err = type(e).__name__ + ": " + str(e).replace(KEY, "***")[:160]
        time.sleep(3 * (i + 1))
if rows is None:
    raise SystemExit("GA4 sessions failed: " + err)
sess, sess_day, sess_batch = {}, {}, {}
for r in rows:
    m = CAMP.search(str(r.get("session_manual_campaign_name") or ""))
    # Australian visits only: Facebook's own link checkers browse from US / Sweden server towns.
    if not m or r.get("country") != "Australia":
        continue
    c, n = m.group(1).lower(), int(float(r.get("sessions") or 0))
    sess[c] = sess.get(c, 0) + n
    sess_day[r["date"]] = sess_day.get(r["date"], 0) + n
    b = str(r.get("session_manual_ad_content") or "").lower()
    b = "r1" if b.startswith("r0") else b
    sess_batch[b] = sess_batch.get(b, 0) + n

# ---- Shopify orders attributed by journey UTM
api = "https://" + os.environ.get("SHOPIFY_SHOP", "bvdxj3-r8.myshopify.com") + "/admin/api/2026-04/graphql.json"
Q = '''query($after:String,$query:String!){ orders(first:100,after:$after,query:$query){
 pageInfo{hasNextPage endCursor} nodes{ processedAt cancelledAt
  customerJourneySummary{ firstVisit{utmParameters{campaign}} lastVisit{utmParameters{campaign}} } } } }'''
orders, order_day, after = {}, {}, None
while True:
    body = json.dumps({"query": Q, "variables": {"after": after, "query": "processed_at:>=" + start}}).encode()
    req = urllib.request.Request(api, body, {"Content-Type": "application/json", "X-Shopify-Access-Token": os.environ["SHOPIFY_TOKEN"]})
    with urllib.request.urlopen(req, timeout=120) as r:
        x = json.load(r)
    if x.get("errors"):
        raise SystemExit("Shopify error: " + json.dumps(x["errors"])[:200].replace(os.environ["SHOPIFY_TOKEN"], "***"))
    c = x["data"]["orders"]
    for o in c["nodes"]:
        if o.get("cancelledAt"):
            continue
        j = o.get("customerJourneySummary") or {}
        for v in ("lastVisit", "firstVisit"):
            camp = (((j.get(v) or {}).get("utmParameters") or {}).get("campaign")) or ""
            m = CAMP.search(camp)
            if m:
                code = m.group(1).lower()
                orders[code] = orders.get(code, 0) + 1
                d = dt.datetime.fromisoformat(o["processedAt"].replace("Z", "+00:00")).astimezone(now.tzinfo).date().isoformat()
                order_day[d] = order_day.get(d, 0) + 1
                break
    if not c["pageInfo"]["hasNextPage"]:
        break
    after = c["pageInfo"]["endCursor"]; time.sleep(.4)

for g in D["groups"] + D.get("more", []):
    g["sessions"] = sess.get(g["code"], 0)
    g["orders"] = orders.get(g["code"], 0)
for h in D.get("history", []):
    h["sessions"] = sess_day.get(h["date"], 0)
    h["orders"] = order_day.get(h["date"], h.get("orders", 0))
# Running record for the "Posts" and "Action" columns.
log, since = D.setdefault("post_log", {}), D.setdefault("pending_since", {})
for g in D["groups"] + D.get("more", []):
    if g.get("live"):
        log[g["code"]] = sorted(set(log.get(g["code"], [])) | {g["live"]})
    if str(g.get("result") or "").startswith(("Pending", "Join requested")):
        since.setdefault(g["code"], now.date().isoformat())
    else:
        since.pop(g["code"], None)
D["batch_sessions"] = sess_batch
# A count like "753 members" must never be stored as 753 million.
D["members"] = {k: (v // 1000000 if v >= 1000000 and v % 1000000 == 0 else v) for k, v in D.get("members", {}).items()}
D["refreshed_at"] = now.strftime("%d %b %Y, %H:%M")
json.dump(D, open(PATH, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
print("refreshed", D["refreshed_at"], "sessions", sum(sess.values()), "orders", sum(orders.values()))
