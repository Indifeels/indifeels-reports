"""Build the encrypted PCID Cost game page for the Indifeels dashboard.

The page holds no product or cost data: it loads it through the cost-tag Supabase function.

Env:
  STOCK_KEY  base64 AES-256 key reused from the Stock report access group

Writes:
  r/cost-game.bin
  r/cost-game.meta.bin
  r/status.json
"""
import base64
import datetime as dt
import gzip
import json
import os
import subprocess
import sys
from zoneinfo import ZoneInfo

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RDIR = os.path.join(ROOT, "r")
TOOLS = os.path.join(ROOT, "tools")
RID = "cost-game"


def write_encrypted(key_b64, name, data):
    key = base64.b64decode(key_b64)
    iv = os.urandom(12)
    os.makedirs(RDIR, exist_ok=True)
    with open(os.path.join(RDIR, name), "wb") as fh:
        fh.write(iv + AESGCM(key).encrypt(iv, gzip.compress(data, 9), None))


def main():
    key = os.environ["STOCK_KEY"]
    with open(os.path.join(TOOLS, "cost_game_template.html"), "rb") as fh:
        write_encrypted(key, f"{RID}.bin", fh.read())
    updated = dt.datetime.now(ZoneInfo("Australia/Sydney")).strftime("%d %b %Y, %-I:%M %p")
    write_encrypted(key, f"{RID}.meta.bin", json.dumps({"updated": updated, "stats": [], "warn": ""}).encode())
    subprocess.run([sys.executable, os.path.join(TOOLS, "status.py"), RDIR, RID, "ok"], check=False)


if __name__ == "__main__":
    main()
