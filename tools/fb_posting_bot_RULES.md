# Facebook Posting Bot: group entry questions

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
