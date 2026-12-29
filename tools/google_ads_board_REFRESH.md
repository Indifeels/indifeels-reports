# Google Ads Control Board (`google-ads-board`)

View-only copy of the live control board that Simar runs in Claude: a Running page and a Set up page, both with the same 26 steps in order. Each running campaign opens to 26 icon tiles in green, yellow, red or grey. Each shows its number beside the average of similar ads (never brand against non-brand), or a goal where no fair average exists, with steps for each one. **Run** opens the live board, because only that one is connected to Google Ads.

- This repo is public. Never commit the page source, campaign plans, keywords or raw rows. Only the encrypted `r/google-ads-board.bin` and `.meta.bin` are committed.
- Source: the live board's `index.html`, `plan.js`, `steps.js`, `tiles.js`, `app.js` with the view-only switch (`window.HUB`), plus its database (`raw`, `app`, `run`, `change`) saved as `snap.json` and `state.json`.
- Build: `python3 tools/google_ads_board.py SRC_DIR --html OUT.html` to preview, then again with `GOOGLE_ADS_BOARD_KEY` set.
- Key: Supabase `report_keys` where `report_id='google-ads-board'`.
- Profit uses the same formula as `tools/google_scorecard.py`. Website orders only, matched by campaign UTM.
- Add to carts, checkouts and the lost values come from Shopify sessions. The hub token cannot read those yet, so in the hub they stay as of the last build from the live board.
- Numbers: the **Refresh** button in the report queues `google-ads-board.yml`, which opens the published page, runs the board's own refresh on it (`google_ads_board_refresh.py` and `.mjs`) and republishes. No schedule yet; one can be added in Schedule Panel.
- Page or campaign changes still come from the live board with the build step above.
