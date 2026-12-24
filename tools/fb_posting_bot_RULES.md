# Facebook Posting Bot: group entry questions

These rules override older numbers or steps in the scheduled task prompt (25 a day is now up to 50; find 3 new groups daily).

Answers must be true. Never claim to live or trade somewhere we don't.

Keep answers minimal: "Yes" or "No". Add detail only when the question asks for it.

| Question | Answer |
|---|---|
| Do you live in Melbourne? | Yes (if suburb or postcode asked: Tarneit 3029) |
| Do you live in Sydney? | No, Melbourne |
| Are you a business? | Yes |
| Do you agree to the group rules? | Read them. Yes only if we will follow them. If they ban promotion or selling, don't join or post. |

Anything else (unclear, illogical, another residency claim, or a conflict with a group rule):
don't answer it. Add it for the owner and move to the next group:

    insert into public.fbbot_questions(group_code,group_name,question) values (...);

At the start of each run read `select * from public.fbbot_questions where status='answered'`,
act on each answer (never submit an untrue one), then set `status='used'`. Used rows stay as
saved answers: reuse them when the same question comes up. Don't add a question that is
already open or answered. Revisit groups noted "entry questions not answered".

## Short links (check before every post)
Shopify redirects /r1-<code> are not created automatically. Before posting a code, create its redirect (urlRedirectCreate, path /r1-m<code>, target /?utm_source=facebook&utm_medium=social&utm_campaign=fb_groups_m<code>&utm_content=r01) if it does not exist. On 10 Dec 2026 posts above m530 were found opening a 404 page.

## Removed groups (owner confirmed 10 Dec 2026)
Never post in codes listed under "removed" in fb_posting_bot_data.json. If their rows are still in the sheet "FB Groups", delete those rows (match on the code in column E).

## Account (owner, 23 Dec 2026)
Do every Facebook action, searching included, only as facebook.com/jessi.kaur.96199. Check the signed-in profile first. If it is any other account, stop and tell the owner; never use his own account.

## Limit and safety (owner, 23 Dec 2026)
Up to 50 posts a day. Not getting blocked matters more than the number. Post only where the group rules allow business/promo posts, or the post waits for admin approval. Rules ban it, or restrictions apply: do not post. Stop on any Facebook warning. 5-8 minutes between posts.

## Photo batches
Batches are in fb_posting_bot_data.json "batches". Owner approvals are rows in fbbot_questions whose question starts "[batch:<id>]" with answer "Approve". Pick with tools/fb_pick_batch.py. Link: redirect /<batch id>-m<code> to /?utm_source=facebook&utm_medium=social&utm_campaign=fb_groups_m<code>&utm_content=<batch id>. Never repeat a batch in the same group; record it in "batch_log". Until a new batch is approved, the approved R1 photos (id r1, link /r1-m<code>) may be used in groups that have not had them. When most groups have had the approved batches, add a new batch of 5 (in stock; men's and women's best sellers plus slow sellers from the Social Push List, themed by community or festival) and insert its approval row.

## New groups (3 a day)
Search as Jessi Kaur. Rank by relevance (Indian, South Asian, Fiji-Indian, Muslim communities; Eid focus on Muslim-dense suburbs, regional towns included), then member count, then read the rules: skip if promotion is banned or restricted. Never buy/sell groups. Add to "candidates" {id,name,url,members,privacy,why (under 12 words),batch,rules} and insert "[group:<id>] <name>" into fbbot_questions. Join/post only after the owner answers "Add". WhatsApp invite links go the same way; the owner joins them.

## Removals
For a group that is rejected, irrelevant, renamed or bans promotion: insert "[remove:<code>] <2-line reason>". Remove only on answer "Remove".

Rows starting "[batch:", "[group:" or "[remove:" are approvals, not group entry questions. After acting set status='used'; they stay on record (approved batches remain approved).

## Red flags (owner, 23 Dec 2026)
The owner finds the flagged groups genuine. Every new "[remove:<code>]" row must also get an entry in fb_posting_bot_data.json "removal_info" {why (what was seen and when), advice, url (the group link)}. Never remove without his "Remove".

## Hourly runs (owner, 23 Dec 2026)
The posting run may be started every hour from 10:00 Melbourne. Only one run posts at a time: after git pull, if tools/fb_posting_bot_lock.json has a "heartbeat" under 20 minutes old, stop silently. Otherwise write the current time there, commit and push (push rejected: stop). Refresh it and push the data after every post, so nothing is posted twice. Stop for the day at 50 posts, or if Facebook showed any warning today. If the computer or Jessi Kaur's sign-in is not available, stop quietly and let the next hour try.

## Stopped on 24 Dec 2026: Facebook warning
At 12:33 Melbourne, opening m587 (groups/Syndey.Bangladeshi) as Jessi Kaur showed "You can't buy or sell items on Facebook ... didn't follow our Community Standards" with a "Request Review" button. Posting stopped after 9 posts. Do not post again until the owner says to resume. Do not press Request Review.
