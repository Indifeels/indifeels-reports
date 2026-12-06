"""Build the encrypted Past Sales report for the Indifeels dashboard.

Every Shopify order since the store began, counted by the month it was placed (Melbourne time), cancelled and test
orders left out. Per month: number of orders, sales (order total after refunds, GST included, shipping included) and
shipping, so the page can switch Incl./Excl. shipping, FY/calendar years and Orders / Sales / AOV.

Runs daily at 12:00 am from the Schedule Panel (history only changes slowly; one Shopify bulk query).

Env: SHOPIFY_TOKEN, SHOPIFY_SHOP, PAST_SALES_KEY (loaded from Supabase by the workflow)
Writes: r/past-sales.bin, r/past-sales.meta.bin, r/status.json
Offline test: python3 tools/past_sales.py --fixture orders.json --out DIR  (no Shopify, no key, no status)
"""
import datetime as dt
import json
import os
import sys
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import product_visibility as pv  # gql, write_encrypted, set_status

RID = "past-sales"
TZ = ZoneInfo("Australia/Melbourne")
TEMPLATE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "past_sales_template.html")

ORDERS = """{ orders{ edges{ node{ id name processedAt cancelledAt test
  currentTotalPriceSet{ shopMoney{ amount } } totalShippingPriceSet{ shopMoney{ amount } } } } } }"""


def fetch_orders():
    import restock_plan as rp  # bulk(): waits for any running bulk query, then reads the JSONL result
    return [l for l in rp.bulk(ORDERS, "past sales orders") if "/Order/" in (l.get("id") or "")]


def money(o, key):
    return float(((o.get(key) or {}).get("shopMoney") or {}).get("amount") or 0)


def monthly(orders, now):
    """-> [[ "YYYY-MM", orders, sales, shipping ], ...] sorted by month; months with no orders inside the range are kept as zero."""
    by = {}
    for o in orders:
        if o.get("cancelledAt") or o.get("test") or not o.get("processedAt"):
            continue
        day = dt.datetime.fromisoformat(o["processedAt"].replace("Z", "+00:00")).astimezone(TZ)
        if day.date() > now.date():
            continue
        k = day.strftime("%Y-%m")
        b = by.setdefault(k, [0, 0.0, 0.0])
        b[0] += 1
        b[1] += money(o, "currentTotalPriceSet")
        b[2] += min(money(o, "totalShippingPriceSet"), money(o, "currentTotalPriceSet"))
    if not by:
        return []
    y, m = map(int, min(by).split("-"))
    out = []
    while (y, m) <= (now.year, now.month):
        k = f"{y}-{m:02d}"
        n, s, h = by.get(k, [0, 0.0, 0.0])
        out.append([k, n, round(s, 2), round(h, 2)])
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out


def keep_rate(now):
    """Average 'you keep per $100 sold' over every FULL month since Profit Flow's data starts (18 Apr 2026).
    Same rules as the Profit Flow report: sales less GST (card only), product cost 32%, Google + Meta ads, fixed costs.
    Returns {"rate", "months": [[YYYY-MM, sales, net]]} or None (never blocks the report)."""
    try:
        import calendar
        import profit_flow as pf
        start, end = pf.START, now.date().isoformat()
        share = pf.ads_share(end)
        days = pf.daily(pf.fetch_orders(start), pf.windsor("google_ads", pf.GOOGLE_ACCT, start, end),
                        pf.windsor("facebook", pf.META_ACCT, start, end), start, now.date(), share)
        fixed = sum(f["amount"] for f in pf.CONFIG["fixed_monthly"] if f["amount"] is not None)
        by = {}
        for r in days:
            k = r["d"][:7]
            dim = calendar.monthrange(int(k[:4]), int(k[5:]))[1]
            card = sum(r[c][0] for c in "GFO")
            sales = card + sum(r[c][1] for c in "GFO")
            net = sales - card / 11 - sales * pf.CONFIG["product_cost_pct"] - r["g"] - r["m"] - fixed / dim
            b = by.setdefault(k, [0.0, 0.0, 0])
            b[0] += sales; b[1] += net; b[2] += 1
        full = [[k, round(v[0]), round(v[1])] for k, v in sorted(by.items())
                if v[2] == calendar.monthrange(int(k[:4]), int(k[5:]))[1] and v[0] > 0]
        if not full:
            return None
        return {"rate": round(sum(m[2] for m in full) / sum(m[1] for m in full), 4), "months": full}
    except Exception as exc:
        print("keep rate skipped:", str(exc)[:300])
        return None


def build_page(rows, now, keep=None):
    h = open(TEMPLATE, encoding="utf-8").read()
    updated = now.strftime("%-d %b %Y, %-I:%M %p").replace("AM", "am").replace("PM", "pm")
    h = (h.replace("__ROWS__", json.dumps(rows, separators=(",", ":")))
          .replace("__KEEP__", json.dumps(keep, separators=(",", ":")))
          .replace("__TODAY__", now.date().isoformat())
          .replace("__DAYFRAC__", str(round((now.hour * 60 + now.minute) / 1440, 4)))
          .replace("__UPDATED__", updated))
    assert "__" not in h.replace("__proto__", ""), "unfilled template placeholder"
    cur = now.strftime("%Y-%m")
    fy_start = f"{now.year - (0 if now.month >= 7 else 1)}-07"
    fy = [r for r in rows if r[0] >= fy_start]
    this_m = next((r for r in rows if r[0] == cur), [cur, 0, 0, 0])
    kfmt = lambda v: f"${v / 1000:,.1f}k" if v >= 10000 else f"${v:,.0f}"
    meta = {"updated": updated, "stats": [
        [kfmt(this_m[2]), "sales this month"],
        [f"{sum(r[1] for r in fy):,}", "orders this financial year"],
        [kfmt(sum(r[2] for r in fy)), "sales this financial year"],
    ]}
    return h, meta


def build():
    now = dt.datetime.now(TZ)
    rows = monthly(fetch_orders(), now)
    if len(rows) < 12:
        raise RuntimeError("fewer than 12 months of orders returned")
    page, meta = build_page(rows, now, keep_rate(now))
    key = os.environ["PAST_SALES_KEY"]
    pv.write_encrypted(key, f"{RID}.bin", page.encode())
    pv.write_encrypted(key, f"{RID}.meta.bin", json.dumps(meta).encode())
    pv.RID = RID
    pv.set_status(True)
    print(json.dumps({"months": len(rows), "first": rows[0][0], "orders": sum(r[1] for r in rows), "stats": meta["stats"]}))


if __name__ == "__main__":
    pv.RID = RID
    if "--fixture" in sys.argv:
        orders = json.load(open(sys.argv[sys.argv.index("--fixture") + 1]))
        out = sys.argv[sys.argv.index("--out") + 1]
        os.makedirs(out, exist_ok=True)
        now = dt.datetime.now(TZ)
        if "--now" in sys.argv:
            now = dt.datetime.fromisoformat(sys.argv[sys.argv.index("--now") + 1]).astimezone(TZ)
        rows = monthly(orders, now)
        page, meta = build_page(rows, now)
        open(os.path.join(out, "past-sales.html"), "w", encoding="utf-8").write(page)
        json.dump(rows, open(os.path.join(out, "rows.json"), "w"))
        print(len(rows), meta)
        sys.exit(0)
    try:
        build()
    except Exception as exc:
        try:
            pv.set_status(False, f"Past sales build failed: {type(exc).__name__}")
        except Exception:
            pv.set_status(False, "Past sales build failed")
        raise
