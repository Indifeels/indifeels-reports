# Facebook Posting Bot: group entry questions

Answers must be true. Never claim to live or trade somewhere we don't.

| Question | Answer |
|---|---|
| Do you live in Melbourne / your suburb or postcode? | Yes, Tarneit 3029 |
| Do you live in Sydney? | No, we're in Tarneit, Melbourne 3029. We previously had a store in Blacktown 2148 and sell online Australia-wide. |
| Are you a business? | Yes, Indifeels, Indian ethnic wear |
| Do you agree to the group rules? | Read them. Yes only if we will follow them. If they ban promotion or selling, don't join or post. |

Anything else (unclear, illogical, another residency claim, or a conflict with a group rule):
don't answer it. Add it for the owner and move to the next group:

    insert into public.fbbot_questions(group_code,group_name,question) values (...);

At the start of each run read `select * from public.fbbot_questions where status='answered'`,
act on each answer (never submit an untrue one), then set `status='used'`. Used rows stay as
saved answers: reuse them when the same question comes up. Don't add a question that is
already open or answered. Revisit groups noted "entry questions not answered".
