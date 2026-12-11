# Moving Matan EDU to the school's own accounts

Goal: before launch (11 Dec 2026), everything the app runs on belongs to **Matan Premier Kindergarten**, not to the
developer's personal accounts. The app keeps the **same address** (matansapp.vercel.app) and **all its data**.

Do it in this order. Each part has a check at the end: do not start the next part until the check passes.
Do the moves in the evening or at the weekend, when nobody is using the app.

---

## Part 0. Decisions for the director (before anything else)

**Decided 7 Dec 2026: the school stays on the FREE plans** (the director did not approve Supabase Pro, about KES 3,250 a
month, or Vercel Pro, about KES 2,600 a month). What that means and how the app makes up for it:

| Free-plan limit | What the app does about it |
|---|---|
| Supabase keeps **no backups** | The director downloads a locked backup **every week** (Staff page > Data backup). The Overview reminds the director when the last one, made on any computer, is 7 days old. |
| Supabase **pauses the database after 7 days without use** (school holidays) | Vercel calls `api/keepalive.js` once a day, so the database is never idle. If it is ever paused anyway: Supabase dashboard > the project > **Restore project**. |
| Vercel's free plan is meant for personal, non-commercial use | Accepted risk for now. If Vercel ever asks, move to Pro or to another host. |

Other decisions:

| Decision | Why it matters | Cost (about) |
|---|---|---|
| **AI provider** | ChatGPT (director's choice, 11 Dec 2026) with Gemini kept as a backup. The switch is `AI_PROVIDER` in Vercel. | Pay per use, with a monthly cap |
| **Who holds the passwords** | The director owns every account. The developer is added as a helper, and can be removed at any time. | - |

---

## Part 1. The school's email account

1. Create one email for the app, owned by the school. For example **matanedu.app@gmail.com** (any free name).
2. Turn on **2-step verification** (Google Account > Security). Use the director's phone.
3. Write down the backup codes and keep them with the director, on paper, somewhere safe.

**Check:** the director can sign in to this email on their own phone.

---

## Part 2. Supabase (the database): move the project, do not rebuild it

Supabase can **transfer** a project to another organisation. Nothing changes inside it: same address, same keys,
same data, same staff logins. So the app does not even notice.

1. Sign in to **supabase.com** with the school email. Create an **organisation** called "Matan Premier Kindergarten".
2. In that organisation: Settings > Members > **Invite** the developer's email as **Owner**.
3. The developer accepts the invite, then opens the project **Matan App Dash** (zsvbrihymyizmoficzwb):
   Project Settings > General > **Transfer project** > choose "Matan Premier Kindergarten".
4. Stay on the **Free** plan (Part 0). Nothing to pay.
5. Turn on **2-step verification** for the school's Supabase login (Account > Security).

**Check:** sign in to the app as the director. Learners, Curriculum, Exams and Report cards all open, with the same children.

---

## Part 3. GitHub (the code)

Only if the agreement says the school owns the code. Otherwise skip this part and give the school a copy instead.

1. Create a GitHub account with the school email. Turn on 2-step verification.
2. The developer: repository **matansapp** > Settings > **Transfer ownership** > the school's account.
3. The school's account: repository > Settings > Collaborators > add the developer, so updates can continue.

**Check:** the school's GitHub account shows the repository with all its history.

---

## Part 4. Vercel (the website and the AI functions)

1. Create a Vercel account with the school email (sign in with the school's GitHub). Turn on 2-step verification.
2. **Add New > Project > Import** the matansapp repository.
3. Before the first deploy, add the **Environment Variables** (Production and Preview). Copy each value from the old
   Vercel project (Settings > Environment Variables), or from Supabase > Project Settings > API:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (secret)
   - `AI_PROVIDER` = `openai` (or `gemini`)
   - `OPENAI_API_KEY` (the key from Part 5), and `GEMINI_API_KEY` if Gemini is kept as a backup
   - `CRON_SECRET` = any long random text (locks the daily keep-awake so only Vercel can run it)
4. Deploy. It gets a temporary address. Open it and sign in: everything should work there.
5. **Keep the same address.** In the **old** Vercel project: Settings > Domains > remove `matansapp.vercel.app`
   (or delete the old project). Then in the **new** project: Settings > Domains > add `matansapp.vercel.app`.
   The staff's installed app and the office QR screen keep working, because the address is the same.

**Check:** open https://matansapp.vercel.app, sign in, open a learner, use one AI button (for a child with AI consent).
In the browser, the old project's address no longer shows a different copy.

---

## Part 5. The AI key (ChatGPT, with Gemini as a backup)

1. With the school email, open **platform.openai.com** > Settings > Billing: add a card and a small prepaid credit.
   This is separate from any ChatGPT Plus subscription.
2. Settings > Limits: set a **monthly budget** (action A13 in docs/privacy-review.md).
3. API keys > Create new secret key. Put it in the new Vercel project as `OPENAI_API_KEY`, set `AI_PROVIDER` = `openai`, and redeploy.
4. Delete the old key in the previous owner's OpenAI account.
5. Backup (optional): a Gemini key from **aistudio.google.com**, with billing on, as `GEMINI_API_KEY`.

**Check:** an AI button works on the live app. In the OpenAI dashboard > Usage, the school's key shows the request.

---

## Part 6. After the move

- [ ] Every account (email, Supabase, GitHub, Vercel, Google AI) has 2-step verification on (action A11).
- [ ] Supabase > Authentication > Sign In / Providers: "Allow new users to sign up" is still **off**.
- [ ] Vercel > the new project > Settings > **Cron Jobs** shows `/api/keepalive` once a day, and the old project's one is gone.
- [ ] Supabase > Advisors: Security and Performance show no new errors.
- [ ] The director downloads a **data backup** from the Staff page, and keeps the file and its password apart.
- [ ] The developer's old Vercel project is deleted, and the developer's personal copies of the keys are gone.

---

## Part 7. Practice restore (proves the backup works)

Do this once, on a **spare** project, never on the real one. It can be done before or after the move.

1. In Supabase (school organisation), create a new project **matan-restore-test** (free plan is fine).
2. SQL Editor: paste and run `SQL/0-rebuild-from-empty.sql`. It already holds every migration up to 17.
   Then Storage: upload PG.pdf, PP1.pdf and PP2.pdf to the **curriculum** bucket.
3. In the real app: Staff page > **Data backup**: download the locked file and note its password.
4. On the computer: `python -I SQL/backup/make-restore.py <backup file>`. Type the password and each staff email.
   It writes a restore file next to the backup (never inside the project folder).
5. Run the restore file in the spare project's SQL Editor. **Delete the restore file** straight after: it is not locked.
6. Point a test copy of the app at the spare project, sign in with a temporary password, and compare: number of
   children, one child's scores, a report card, the curriculum ticks. (The developer sets up the test copy.)
7. When it matches, **delete the spare project** (Project Settings > General > Delete project).

**Check:** the spare project shows the same children and scores as the real app. Then the backup is proven.
