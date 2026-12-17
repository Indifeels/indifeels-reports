# Veronica board worker

Lists: `bot-army/` (Director tab and the SEO board; admins only). Data: Supabase `cc_decisions`, `cc_bot_runs`, `seo_agent_state`.
Skills: `veronica-seo-agent`, `veronica-semrush`. Never the Semrush API or connector.

## Each run, in order
1. If public.veronica_link has a paired fingerprint, leave Ask requests and browser starts to the PC worker. If you cannot verify pairing, do not compete for those jobs. Never use SEMrush APIs or connectors even if Chrome is unavailable. Do not change a queued job into a scheduled job or promise a midnight retry. Notes: cards with `awaiting='agent'`. Answer or redraft, append `{by:'agent', action:'Question'|'Reviewed', text, at}` to `thread`, set `awaiting='owner'` if an answer is needed, else null. A redrafted review reply goes in `payload.draft` and stays `pending`.
2. Approve does not run anything. Only cards where Start was pressed or a chosen time arrived (the PC worker polls for browser tasks) (`status='approved'` and `work_state='start'`), by `director_rank`. Set `work_state='working'`; when stuck set `work_state='help'`. Max 5 per run. Re-check each against live data first. Done and verified: `status='applied'`, `applied_at`, `result_note`, before/after logged. Stale or unclear: `work_state='help'`, `awaiting='owner'`, one short question. Error: `status='failed'` with the reason.
3. Reviews, only when 3+ days since `seo_agent_state.review_check.last`.
4. New cards: up to 3, no duplicates of pending, approved, applied or rejected ones.
5. Mondays: refresh `seo_agent_state.gbp_stats`.
6. Log one `cc_bot_runs` row with bot `Veronica · SEO`.

## Review card
`id` rev-YYYYMMDD-n, `bot` 'Veronica · SEO', `area` 'Google reviews', `approver` 'both', `payload` {reviewer, stars, review, draft}.
Only reviews newer than the watermark in `review_check.watermark_reviewer`. Older reviews are never answered.

## Start button
Bot Army Start calls `bot_start()`; scheduled times are handled by `bot_dispatch()` (pg_cron, every minute). Browser tasks stay queued until claimed. A paired PC checks every 20 seconds while idle. Claims use veronica_poll with a ten-minute lease. PC replies require owner review and cannot mark an operation applied. Cloud starts still use the existing Claude routine. Use conditional updates on status, work_state and updated_at to avoid duplicate work. See bot-army/worker-setup.html and tools/veronica_browser_queue.sql. Never commit secrets.

## Semrush board (Bot Army > Semrush Strategy)
Ten area tiles come from `seo_agent_state.semrush_areas` (kept in the database, not this public repo). Tasks are `Veronica · SEO` rows: `payload.sem_area` = tile id, `payload.board='semrush'` for Semrush-only tasks. Refresh scores and `at` on the Monday full run; never invent a score (use null).

## Card format
Every new task sets `payload.brief` = {w: what, d: my advice, c: what changes, i: impact, r: None|Low|Medium|High, rt: risk in a few words, who: who can approve}. One short line each. Long detail stays in `why` / `change_detail` (shown only under More info).

## Computer tasks
Set `payload.browser=true` on any task that needs Chrome. Start runs it now; only the owner picks a later time. Nothing is queued for midnight. `payload.brief.p` = the plan in one line.
