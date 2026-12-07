# Veronica board worker

Board: `semrush-board/` (hub tile `semrush-board`, admin-only). Data: Supabase `cc_decisions`, `cc_bot_runs`, `seo_agent_state`.
Skills: `veronica-seo-agent`, `veronica-semrush`. Never the Semrush API or connector.

## Each run, in order
1. Notes: cards with `awaiting='agent'`. Answer or redraft, append `{by:'agent', action:'Question'|'Reviewed', text, at}` to `thread`, set `awaiting='owner'` if an answer is needed, else null. A redrafted review reply goes in `payload.draft` and stays `pending`.
2. Approved cards (`status='approved'`), Google Business Profile first, then oldest. Max 5 per run. Re-check each against live data first. Done and verified: `status='applied'`, `applied_at`, `result_note`, before/after logged. Stale or unclear: `status='pending'`, `awaiting='owner'`, one short question. Error: `status='failed'` with the reason.
3. Reviews, only when 3+ days since `seo_agent_state.review_check.last`.
4. New cards: up to 3, no duplicates of pending, approved, applied or rejected ones.
5. Mondays: refresh `seo_agent_state.gbp_stats`.
6. Log one `cc_bot_runs` row with bot `Veronica · SEO`.

## Review card
`id` rev-YYYYMMDD-n, `bot` 'Veronica · SEO', `area` 'Google reviews', `approver` 'both', `payload` {reviewer, stars, review, draft}.
Only reviews newer than the watermark in `review_check.watermark_reviewer`. Older reviews are never answered.
