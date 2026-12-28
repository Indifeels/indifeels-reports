"""Refresh the numbers in the published Google Ads Control Board (hub report id: google-ads-board).

The page source is private, so this opens the encrypted page that is already published, runs the board's own Refresh on it
(google_ads_board_refresh.mjs), puts the new numbers in and encrypts it again. Nothing private is written to the repo.
Env: GOOGLE_ADS_BOARD_KEY, WINDSOR_API_KEY, SHOPIFY_TOKEN. Test on a plain page: --html IN.html OUT.html
"""
import gzip, json, os, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import google_ads_board as B

test = sys.argv[2:4] if sys.argv[1:2] == ["--html"] else None
if test:
    page = open(test[0], encoding="utf-8").read()
else:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    blob = open(os.path.join(B.RDIR, f"{B.RID}.bin"), "rb").read()
    page = gzip.decompress(AESGCM(B.key()).decrypt(blob[:12], blob[12:], None)).decode("utf-8")

# One-off page changes, applied once to the published page: [[old, new], ...]
patch = os.path.join(B.TOOLS, "google_ads_board_patch.json")
if os.path.exists(patch):
    for old, new in json.load(open(patch, encoding="utf-8")):
        if new in page and (old not in page or old in new):
            continue
        if page.count(old) != 1:
            sys.exit("a page change does not fit the published page")
        page = page.replace(old, new)

start = page.index("<script>window.SNAP=") + len("<script>")
end = page.index("</script>", start)
data, dec, i, V = page[start:end], json.JSONDecoder(), 0, {}
while i < len(data):  # window.NAME={json};
    name, i = data[i + 7:data.index("=", i)], data.index("=", i) + 1
    V[name], i = dec.raw_decode(data, i)
    i += 1
with tempfile.TemporaryDirectory() as d:
    a, b = os.path.join(d, "page.html"), os.path.join(d, "out.json")
    open(a, "w", encoding="utf-8").write(page)
    subprocess.run(["node", os.path.join(B.TOOLS, "google_ads_board_refresh.mjs"), a, b], check=True)
    S = json.load(open(b, encoding="utf-8"))
state = dict(url=V["HUB"], app=S["app"], run=S["run"], change=S["change"])
page = page[:start] + B.head(S["raw"], state) + page[end:]
if test:
    open(test[1], "w", encoding="utf-8").write(page)
    print("wrote", test[1], B.tile(S["raw"], state))
else:
    B.publish(page, S["raw"], state)
