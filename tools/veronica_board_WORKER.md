# Veronica board worker

Lists: `bot-army/` (Director tab and the SEO board; admins only). Data: Supabase `cc_decisions`, `cc_bot_runs`, `seo_agent_state`.
Skills: `veronica-seo-agent`, `veronica-semrush`. Never the Semrush API or connector.

## Each run, in order
1. Notes: cards with `awaiting='agent'`. Answer or redraft, append `{by:'agent', action:'Question'|'Reviewed', text, at}` to `thread`, set `awaiting='owner'` if an answer is needed, else null. A redrafted review reply goes in `payload.draft` and stays `pending`.
2. Approve does not run anything. Only cards where Start was pressed or a chosen time arrived (the start runner fires this worker for browser tasks) (`status='approved'` and `work_state='start'`), by `director_rank`. Set `work_state='working'`; when stuck set `work_state='help'`. Max 5 per run. Re-check each against live data first. Done and verified: `status='applied'`, `applied_at`, `result_note`, before/after logged. Stale or unclear: `work_state='help'`, `awaiting='owner'`, one short question. Error: `status='failed'` with the reason.
3. Reviews, only when 3+ days since `seo_agent_state.review_check.last`.
4. New cards: up to 3, no duplicates of pending, approved, applied or rejected ones.
5. Mondays: refresh `seo_agent_state.gbp_stats`.
6. Log one `cc_bot_runs` row with bot `Veronica · SEO`.

## Review card
`id` rev-YYYYMMDD-n, `bot` 'Veronica · SEO', `area` 'Google reviews', `approver` 'both', `payload` {reviewer, stars, review, draft}.
Only reviews newer than the watermark in `review_check.watermark_reviewer`. Older reviews are never answered.

## Start button
Bot Army Start calls `bot_start()`; scheduled times are handled by `bot_dispatch()` (pg_cron, every minute). Both fire a Claude API-triggered task using the Vault secrets `routine_fire_url` and `routine_fire_token`. One task runs at a time; `depends_on` blocks until the earlier task is finished. Never commit those values.

## Semrush board (Bot Army > Semrush Strategy)
Ten area tiles come from `seo_agent_state.semrush_areas` (kept in the database, not this public repo). Tasks are `Veronica · SEO` rows: `payload.sem_area` = tile id, `payload.board='semrush'` for Semrush-only tasks. Refresh scores and `at` on the Monday full run; never invent a score (use null).

## Card format
Every new task sets `payload.brief` = {w: what, d: my advice, c: what changes, i: impact, r: None|Low|Medium|High, rt: risk in a few words, who: who can approve}. One short line each. Long detail stays in `why` / `change_detail` (shown only under More info).

## Computer tasks
Set `payload.browser=true` on any task that needs Chrome. Bot Army Start then queues it for the nightly computer worker (the cloud start runner cannot launch it). `payload.brief.p` = the plan in one line.
