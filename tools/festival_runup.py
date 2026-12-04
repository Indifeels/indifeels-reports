"""Build the encrypted Festival Run-up report for the Indifeels dashboard.

Daily orders / sales / shipping since the store began (Melbourne time, cancelled and test orders left out), plus the
festival list in tools/festival_dates.json. The page lines up the 60 days before each festival, one line per year,
with a daily / cumulative switch. A festival whose date is within 60 days is "live": its run for this year is drawn up
to yesterday and becomes part of the comparison.

Runs daily at 12:15 am from the Schedule Panel (one Shopify bulk query).

Env: SHOPIFY_TOKEN, SHOPIFY_SHOP, FESTIVAL_RUNUP_KEY (loaded from Supabase by the workflow)
Writes: r/festival-runup.bin, r/festival-runup.meta.bin, r/status.json
Offline test: python3 tools/festival_runup.py --fixture orders.json --out DIR [--now ISO]  (no Shopify, no key, no status)
"""
import datetime as dt
import json
import os
import sys
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import product_visibility as pv  # write_encrypted, set_status
import past_sales as ps          # fetch_orders (bulk), money

RID = "festival-runup"
TZ = ZoneInfo("Australia/Melbourne")
TEMPLATE = os.path.join(HERE, "festival_runup_template.html")
DATES = os.path.join(HERE, "festival_dates.json")
RUN = 60


def daily(orders, now):
    """-> [[ "YYYY-MM-DD", orders, sales incl. shipping, shipping ], ...] sorted; days with no orders are left out (the page treats them as 0)."""
    by = {}
    for o in orders:
        if o.get("cancelledAt") or o.get("test") or not o.get("processedAt"):
            continue
        day = dt.datetime.fromisoformat(o["processedAt"].replace("Z", "+00:00")).astimezone(TZ)
        if day.date() > now.date():
            continue
        k = day.strftime("%Y-%m-%d")
        total = ps.money(o, "currentTotalPriceSet")
        b = by.setdefault(k, [0, 0.0, 0.0])
        b[0] += 1
        b[1] += total
        b[2] += min(ps.money(o, "totalShippingPriceSet"), total)
    return [[k, v[0], round(v[1], 2), round(v[2], 2)] for k, v in sorted(by.items())]


def festivals():
    data = json.load(open(DATES, encoding="utf-8"))
    return data["festivals"]


def live_stats(rows, fests, now):
    """Headline stats for the hub tile: the festival inside its 60-day run (soonest first), else the next one coming."""
    today = now.date()
    best = None
    for f in fests:
        nxt = min((dt.date.fromisoformat(d) for d in f["dates"].values() if dt.date.fromisoformat(d) >= today), default=None)
        if nxt and (best is None or nxt < best[1]):
            best = (f, nxt)
    if not best:
        return [["", "no upcoming festival"]]
    f, nxt = best
    days = (nxt - today).days
    if days > RUN:
        return [[f["name"], f"run starts in {days - RUN} days"], [nxt.strftime("%-d %b"), "festival day"]]
    start, last = nxt - dt.timedelta(days=RUN), today - dt.timedelta(days=1)
    m = {r[0]: r for r in rows}
    s = sum(m[d][2] for d in m if start.isoformat() <= d <= last.isoformat())
    # same days last year: previous year's date of this festival
    prev = next((dt.date.fromisoformat(d) for y, d in sorted(f["dates"].items(), reverse=True) if dt.date.fromisoformat(d) < today - dt.timedelta(days=200)), None)
    out = [[f["name"], f"live, day {RUN - days} of {RUN}"], [f"${s:,.0f}", "sales in this run so far"]]
    if prev:
        ps0 = prev - dt.timedelta(days=RUN)
        pl = ps0 + (last - start)
        p = sum(m[d][2] for d in m if ps0.isoformat() <= d <= pl.isoformat())
        if p > 0:
            out.append([f"{(s - p) / p * 100:+.0f}%", f"vs {prev.year} same point"])
    return out


def build_page(rows, now):
    h = open(TEMPLATE, encoding="utf-8").read()
    updated = now.strftime("%-d %b %Y, %-I:%M %p").replace("AM", "am").replace("PM", "pm")
    fests = festivals()
    h = (h.replace("__FEST__", json.dumps(fests, separators=(",", ":")))
          .replace("__DAYS__", json.dumps(rows, separators=(",", ":")))
          .replace("__TODAY__", now.date().isoformat())
          .replace("__UPDATED__", updated))
    assert "__" not in h.replace("__proto__", ""), "unfilled template placeholder"
    return h, {"updated": updated, "stats": live_stats(rows, fests, now)}


def build():
    now = dt.datetime.now(TZ)
    rows = daily(ps.fetch_orders(), now)
    if len(rows) < 365:
        raise RuntimeError("fewer than a year of order days returned")
    page, meta = build_page(rows, now)
    key = os.environ["FESTIVAL_RUNUP_KEY"]
    pv.write_encrypted(key, f"{RID}.bin", page.encode())
    pv.write_encrypted(key, f"{RID}.meta.bin", json.dumps(meta).encode())
    pv.RID = RID
    pv.set_status(True)
    print(json.dumps({"days": len(rows), "first": rows[0][0], "orders": sum(r[1] for r in rows), "stats": meta["stats"]}))


if __name__ == "__main__":
    pv.RID = RID
    if "--fixture" in sys.argv:
        orders = json.load(open(sys.argv[sys.argv.index("--fixture") + 1]))
        out = sys.argv[sys.argv.index("--out") + 1]
        os.makedirs(out, exist_ok=True)
        now = dt.datetime.now(TZ)
        if "--now" in sys.argv:
            now = dt.datetime.fromisoformat(sys.argv[sys.argv.index("--now") + 1]).astimezone(TZ)
        rows = daily(orders, now)
        page, meta = build_page(rows, now)
        open(os.path.join(out, "festival-runup.html"), "w", encoding="utf-8").write(page)
        print(len(rows), meta)
        sys.exit(0)
    try:
        build()
    except Exception as exc:
        try:
            pv.set_status(False, f"Festival run-up build failed: {type(exc).__name__}")
        except Exception:
            pass
        raise
