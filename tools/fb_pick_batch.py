"""Pick the photo batch for a group: approved, never used in that group, best audience fit, else random.
Usage: python3 tools/fb_pick_batch.py <code> "<group name>" <approved ids, e.g. bp,be>   -> prints batch id
After the post is submitted add the id to batch_log[<code>] in fb_posting_bot_data.json.
"""
import json, os, random, re, sys
D = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fb_posting_bot_data.json"), encoding="utf-8"))
code, name, approved = sys.argv[1], sys.argv[2], set(sys.argv[3].split(",")) if len(sys.argv) > 3 else set()
used = set(D.get("batch_log", {}).get(code, []))
free = [b for b in D["batches"] if b["id"] in approved and b["id"] not in used]
fit = [b for b in free if b["match"] and re.search(b["match"], name, re.I)] or [b for b in free if b["id"] == "bm"] or free
print(random.choice(fit)["id"] if fit else "NONE: every approved batch already used here, propose a new batch")
