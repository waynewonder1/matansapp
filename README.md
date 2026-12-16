# Matan Kindergarten system

A school system for Playgroup, PP1 and PP2. It runs on **Vercel** (the website and the small AI functions) and **Supabase** (the database and sign-in). There is no other server.

## What is in the project

| Path | What it does |
| --- | --- |
| `index.html`, `style.css`, `app.js` | The whole website. No build step. |
| `config.js` | Your Supabase address and public key. Keep your own copy. Leave `API_URL` as an empty string. |
| `api/*.js` | Vercel functions that hold secrets: AI planning, tier suggestion, question drafting, exam helper, report notes, staff logins. |
| `api/learners/[id]/insights.js` | The "Generate insights" button. |
| `sql/` | Database migrations, run once each in the Supabase SQL Editor, in number order. |
| `vercel.json` | Tells Vercel how long each function may run. |

## Set up

1. **Database.** In Supabase, open the SQL Editor and run every file in `sql/` in number order (migration 4 to 19 are the newest; 18 adds the parent page, 19 school fees). For a brand-new, empty Supabase project, run `SQL/0-rebuild-from-empty.sql` instead: it already holds migrations up to 17, so afterwards run only migration 18 and newer. Moving to the school's own accounts: see `docs/hosting-move.md`. Skip any you already ran.
2. **Secrets.** In Vercel, open your project, then Settings, then Environment Variables. Add these for Production and Preview:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (secret, only used to create staff logins)
   - `GEMINI_API_KEY`
   - `GEMINI_MODEL` (for example `gemini-2.5-flash`)
3. **Deploy.** Push to GitHub. Vercel deploys by itself. Redeploy once after adding or changing variables.
4. **First check.** Sign in as the director. Open Staff, Learners, Curriculum and Report cards.

## Who can do what

- **Director:** everything, including staff and roles.
- **Senior teacher:** all classes, can approve questions, no Teaching insights.
- **Class teachers (Playgroup, PP1, PP2):** their own class only.

## Demo mode

For presentations, add `?demo` to the address (or use "Open the demo" on the sign-in page). The app then runs with 24 made-up children and 4 made-up staff, entirely inside the browser tab: nothing is read from or saved to the real database, the AI answers are canned (nothing is sent to Gemini), WhatsApp messages are shown on screen instead of sent, and every change disappears on refresh. The yellow bar at the top has "View as" buttons for the director, senior teacher and class teachers, and printed report cards say "Sample report card · made-up child". The question bank, curriculum, classes and terms in the demo are the real ones, copied into `demo-data.js` by `python -I SQL/backup/make-demo-data.py` (run it again after refreshing the rebuild file). The made-up children are in `demo.js`. The demo also has two sample exams: an approved PP1 Mid-term with five children already assessed (try the Results table and the Assessment tab), and a PG Opener waiting for approval.

## Monthly plans

Each month the AI drafts every consenting child's goals and individual test again. This starts by itself a few seconds after the director, senior teacher or a class teacher signs in, for the classes that person can see. A box in the corner shows progress and has a Stop button, and people can keep working while it runs. Anything left over (stopped, failed, or a child added later) is tried again at the next sign-in. The "Make plans" button on the Learners page does the same by hand. Nothing is used until a teacher approves it.

## Offline use and installing

Matan EDU installs like an app:
- **Android (Chrome):** menu, then "Add to Home screen" or "Install app".
- **iPhone (Safari):** Share, then "Add to Home Screen".

Without internet, it still opens for the person last signed in on that phone. It shows what that phone loaded the last time it had internet, and a red bar says so.

**What works offline:**
- Pages opened before with internet show their records. Once a day, with internet, the app also loads every child in the teacher's own class onto the phone, so any of them can be assessed offline.
- **Attendance, the teacher register and end-of-term scores can be saved offline.** They wait on the phone and upload by themselves when the internet is back. A bar shows how many are waiting, with an "Upload now" button.
- Scores get their ID on the phone, so an upload that is retried never saves them twice.
- If the database refuses a waiting save, the bar shows why, with "Try again" and "Discard".
- Signing out with saves still waiting asks first. The saves stay on the phone until that person signs in there again.
- A page never opened online says it needs internet.
- Everything else (AI, notes, report comments, backups, staff changes) needs internet.

**How it works:** `sw.js` keeps the copy and `manifest.webmanifest` describes the app.

**What is stored on the phone:**
- Health notes and doctor's reports are never stored.
- The copy is deleted when that person signs out, or when someone else signs in on the phone.
- On a shared phone or computer, staff should sign out.
- After changing the app files, raise the number in `SHELL_CACHE` in `sw.js` if phones keep an old copy. Normally they pick up changes by themselves when online.

## Messages to parents

The Parents page sends every parent in a class either a personal **term update** or the same **notice**, in English:
- A term update covers attendance, the level in each learning area, what the child does best and one thing to try at home.
- Each parent has a WhatsApp and an SMS button. Notices also have "SMS to all", which opens one SMS with every number filled in.
- Everything opens on the staff member's own phone, and they press send there. The app sends nothing by itself, and the school pays no bulk-SMS fees.
- Each tap is saved in `parent_messages`, so the page shows when each family was last messaged.
- Messages never mention support tiers, needs or health.
- Teachers see only their own class.

## Parent app (parent.html, "Matan Parents")

School-to-parent communication and each child's progress. Needs migration 18, and `PARENT_PIN_SECRET` in Vercel.
- **Signing in (like Zeraki):** the first time, the parent opens a one-time **WhatsApp invite link**, types the last 4 digits of their phone number and chooses a **4-number PIN**. After that: phone number + PIN. The phone stays signed in.
  - Invites: Parents page > **Invite parents** > **Make invite link** > **Send by WhatsApp**. A link works once, for 14 days, and stops after 5 wrong tries. A new link stops the old one.
  - **Forgot PIN:** send a new invite link; the parent chooses a new PIN.
  - 5 wrong PINs in a row lock that phone number for 15 minutes. Easy PINs (1111, 1234 ...) are refused.
  - The PIN is never stored. The real password is made from the phone number, the PIN and `PARENT_PIN_SECRET` (any long random text, set once in Vercel and never changed: changing it means every parent must set a new PIN).
  - One login per phone number: a parent with two children sees both.
- **News:** Parents page > **News (parent app)**. Teachers post to their own class; the director and senior teacher to any class or the whole school. Ready-made starts: things to bring, swimming, check results, school closing, parents' meeting. A post can need action: parents press **Done**, and staff see who has seen it and who is done.
- **The parent's home page:** "Welcome back, Mama Amani", a small dashboard per child (today, attendance, learning areas going well, things to do, one line on how the child is doing), "things the school needs from you", news, and each child's learning: the level in each learning area (in words), what they do best, a tip for home, the teacher-checked AI summary, and the last 10 school days. Never support tiers, needs, health, teacher notes or other children.
- **Kept up to date by itself:** whenever staff open the app or take the register, the app saves a small summary per child (`parent_snapshots`). Parents can read nothing else: every other table needs a staff login.
- **Remove access** (Invite parents) cuts a parent off at once, for example when a phone is lost.
- Server part: `api/parent.js`. Demo: open `parent.html?demo`.
- **Notifications** (free, Web Push, `api/_push.js`): the parent presses **Turn on notifications** once. Their phone then gets a message when a post goes up, when their child's learning levels change (at most once a day per child), and at **6 pm** if there is news they have not opened (last 7 days) or something not done. On an iPhone, the parent must first add Matan Parents to the Home Screen (the app explains how). Messages are encrypted for the phone. The 6 pm reminder runs in the daily keep-awake job and needs `CRON_SECRET` in Vercel (so nobody else can trigger it).
- **Photos** (Parents page > **Photos**): only for children whose guardian signed the photo consent (recorded as `learner_consents` kind `media`; staff record it, only the director can withdraw it, which deletes the child's photo at once).
  - **Child's photo:** shown on the parent's dashboard. Shrunk to 640 px on the phone first, which also removes the hidden location details.
  - **Activity photos:** up to 6 per news post (shrunk to 1600 px). Before posting, the teacher ticks that only children with photo consent can be seen; the app lists the children without it.
  - Photos are in a **private** store (`parent-photos`); the app shows them with links that stop working after 1 hour. A parent sees only their own child's photo and the posts for their class or the whole school.
  - **Parent's app:** "This week at Matan" (days in school, activities, photo strip), and a **📸 Photos** gallery grouped by month with a full-screen viewer.
- **Friday recap:** the 6 pm job on Fridays sends every parent with notifications "Amani's week at Matan" (days in school, activities, photos, anything not done). On the last Friday of the month it adds "The December album has N photos".
- **School fees** (migration 19; Parents page > **School fees**, director and senior teacher only; teachers do not see fees):
  - **How parents pay (whole school):** the M-Pesa Paybill number, what parents type as the account number, an optional payment link (for example from TendePay), and a note.
  - **Per child, for the current term:** the fee, the amount paid so far, and optionally the child's own account number or payment link (for example their TendePay invoice link). **Same fee for every child** fills in the fee for children who have none yet.
  - **Parent's app:** a **💳 School fees** card per child: fee, paid, balance (or "✓ Paid"), and how to pay with a **Pay now** button.
  - The app **never handles money**: parents pay as before (M-Pesa, bank or TendePay) and the office types the new total paid. TendePay has no public connection for apps yet; if the school gets API access from TendePay, payments could later be marked paid automatically.

## Staff sign-in with a QR code

This needs migration 13, run after migration 12.

1. **Set up the office screen:** on the office computer or a tablet, sign in as the director or senior teacher. Open **Staff, Open the sign-in screen**, or **Attendance, Teachers, Open the sign-in QR screen**, and leave it on. It shows a big QR code, the time and today's list.
2. **Staff scan it:** when they arrive and when they leave, they press **Scan QR to sign in / out** (at the top of the app, and on Attendance, Teachers), which opens the camera inside the app. Their phone's own camera app works too. They must be signed in to Matan EDU on their own phone (if not, they sign in and it finishes the scan, within 3 minutes).
   - **First scan of the day:** signs them in, as Present, or Late after the time the director sets on the Staff page.
   - **A later scan:** signs them out. A second scan within 30 minutes of signing in is ignored as a double scan.
3. **Why it can't be faked:** the code changes every minute. It is worked out from a secret that only the director and senior teacher can read, and the database checks it (`matan_clock`). A photo of an old code does not work, so nobody can sign in from home or for a colleague.
4. **Manual marking still works:** the director and senior teacher can still mark or correct anyone in Attendance, Teachers, including the new "Left" time.

## Printing

The Print buttons print just the sheet, with the school's name and the date, on A4. Use "Save as PDF" in the print window to keep a copy.

- **Attendance, Learners:** choose a month, then **Print month**. You get the class register with every child by every school day (✓, L, A), with totals.
- **Attendance, Teachers (director only):** choose a month, then **Print month**. You get each staff member's days, with sign-in and sign-out times and totals.
- **Report cards, Whole class:** choose a term, then:
  - **Print exam results sheet:** every child's score and KICD level in each area, with averages and signature lines.
  - **Print all report cards:** one A4 page per child.

## Exams (exam bank)

This needs migration 15, run after 12 to 14. Also run **migration 16**: without it the live database refuses to save scores with "infinite recursion detected in policy for relation assessment_records".

1. **Make an exam:** open the **Exams** tab, then **New exam**. Choose the class, the type (Opener, Mid-term or End-of-term) and a title.
2. **Choose what it covers:** there is one tab per subject (Language, Maths, Environment, Creative, Christian RE), each showing how many sub-strands are ticked, and a line "This exam will cover: …" with a warning for any subject left empty. Each tab has its own **Tick taught / Tick all / Clear** buttons. Every sub-strand of the class is listed. Those ticked as taught on the Curriculum page are marked "Taught this term" or "Taught earlier", and are ticked to start with. Use **Tick all taught**, **Tick all**, **Clear**, or **Show only taught** to shorten the list. Sub-strands not yet taught can be chosen too; a note asks to check the children have learned them. Choose 1 to 3 questions per sub-strand.
3. **Fill it:** matching approved questions from the question bank are filled in. The rest are left empty for the teacher to write. In the editor you can:
   - set a picture (an emoji or a word), the question, and what to look for;
   - move, remove or add questions;
   - swap one for a bank question;
   - use the subject tabs (with question counts) and **All subjects** to see the whole exam. A subject with no questions can be filled with **Add a question for each taught … sub-strand**, then **Fill the empty questions with AI**, or one at a time from any of its sub-strands.
3b. **Exam helper (AI):**
   - On the new-exam form, add instructions (for example "simple words, use real objects"). Leave "Fill … using AI straight away" ticked, and the AI writes every question the question bank could not fill, plus adapted versions for Tier C children.
   - In the editor, **Fill the empty questions with AI** does the same at any time.
   - **Ask the AI** takes requests such as "make question 3 easier" or "add more counting".
   - The AI (`api/ai-exam.js`) only receives the class, the learning areas, the sub-strands, the questions and your instructions, never anything about a child. Everything it writes is a draft that a person reads, and the exam is still approved by the director or senior teacher.
4. **Approve it:** the teacher presses **Send for approval**. The director or senior teacher then **Approves** it, **Sends it back to draft**, or **Archives** it. Approved exams stay in the bank. **Make a copy** reuses one in a later term.
5. **Print the full exam (all subjects):** gives one paper copy of every subject for the teacher's file.
6. **Children in Tier C:** each question can have an **adapted version**: simpler words, real objects or touch, with its own "look for". The editor shows how many children in the class are in Tier C, and how many adapted versions are written. When a Tier C child is assessed, the adapted version is shown, or the normal question where none is written. (These columns were added to migration 15 on 30 Nov 2026: if you ran it before then, run it again.)
7. **Assess the class with it:** on an approved exam press **Assess [class] with this exam**, or open the **Assessment** tab and choose the exam in the **Exam** row. Then:
   - Call each child and score each question 0 to 5, NA or DA, the same as before.
   - Tier C children see the adapted version automatically. The normal question is shown underneath, and "Task was adapted" is ticked.
   - The class list shows how far each child is in that exam.
   - Without internet it works as before: the scores wait on the phone. A teacher's phone keeps its class's approved exams once a day while online.
7b. **Mark sheet (paper exams):** if the children did the exam on paper, open the exam and press **Mark sheet**. The Assessment tab has a button for it too.
   - It shows one row per child and one box per question. Type 0 to 5, NA or DA, and press Enter to go down to the next child.
   - **Save marks** saves every area where all the boxes for a child are filled. It lists any area that is not complete, or that has a wrong mark (outlined in red).
   - Saved marks turn grey and are locked. Correct them with "Correct mine" on the child's profile.
   - Typing that is not saved yet is kept on this device, so a refresh does not lose it.
   - **Print a blank mark sheet** gives a paper copy with every child's name to fill in by hand.
   - The marks are saved exactly like the Assessment tab saves them, offline too. Tier C children are marked against the adapted version.
7c. **Photo marking (AI):** on the mark sheet, **Print the photo mark sheet** gives a marks page with every subject (a long exam of more than 12 questions takes two), **row numbers instead of names**, a **sheet code**, and a separate class list (number to name) that is kept and never photographed. Only children with the guardian's AI consent are on it; the others are typed by hand. After writing the marks on it, press **Take or choose a photo** for each page. The AI (`api/ai-marks.js`) reads the marks and fills the boxes: **blue** = filled from the photo, **yellow** = the AI was unsure, or it differs from what was typed. Save is blocked until every yellow box is checked (click it and press Enter, or type the right mark). Nothing is saved without a person checking. Typing is quicker too: a mark moves on to the next box by itself, and **N** = NA, **D** = DA.
8. **Results:** an approved exam has a **Results** table with each child's average per area, and the class average.
   - Once any child has been assessed, the exam is **locked**, so every child answers the same questions.
   - To change a locked exam, use **Make a copy**.

**What counts where:**
- Only **End-of-term** exams count for the report card, the progress graph and the exam results sheet. Scores entered before exams existed still count as before.
- Opener and Mid-term results show on the exam's Results table and in the child's assessment records, labelled with the exam's name.
- An End-of-term exam covers all five areas. Where it has no questions for an area, the approved question bank questions are used, so the report card is complete.
- When a class has an approved End-of-term exam, the learner's **Start end-of-term exam** button uses it.
- A class can have only one approved End-of-term exam per term.
- Exams contain nothing about any child. The scores are saved like every other score, with the exam they belong to.

## Curriculum ticks

Any teacher can tick a sub-strand as taught, but **only the director or the senior teacher can untick one**. With migration 13 the database also refuses it, not just the app. Migration 14 makes the director's untick go through one checked database function (`matan_untick`); run it if a tick comes back after unticking.

## Data protection tools (director)

These need migration 12. They are on the Staff page, under Data protection, and on each child's page.

- **Download everything about a child:** for a guardian's request under the Kenya Data Protection Act (section 26). It saves one readable file (HTML) with every record about the child, including health information. Open it to read or print it, give it only to the guardian, then delete it from the computer.
- **How long records are kept:** the director chooses 1 to 7 years after a child leaves. "Mark as left school" now records the date. Nothing is deleted by itself. The Overview says when a child's time is up, and when no rule has been chosen yet.
- **Delete a child's records:** only for a child already marked as left. You must give a reason and type the child's first name. It deletes everything about the child in one step that cannot be half done (`matan_erase_learner` in the database). It cannot be undone, and later backups will not have the records.
- **The deletion list:** a note is kept of each deletion with the date, class, reason, number of records and who did it, but **no name**. This lets the school show it deleted records without keeping them.
- **Bring back:** returns a child marked as left by mistake to the class lists.

## Privacy

No child's or guardian's name, phone number, email or ID number is sent to the AI: the server removes them from any typed text first (`api/_privacy.js`). The support-tier suggestion does send the doctor's report with those details removed, because that is what it reads. AI features only run when the guardian's AI consent is recorded, and the server checks it. The AI only drafts: a teacher reads and approves everything. Children's health information is sensitive under the Kenya Data Protection Act 2019. See `docs/privacy-review.md` for the full review and the school's to-do list (ODPC registration, Gemini paid tier, consent forms, retention).

## Problems

- "The AI service is not set up yet": an environment variable is missing in Vercel, or you have not redeployed since adding it.
- "No guardian consent": tick the consent box on the learner's page first.
- A new tab says it needs migration-8: run `sql/migration-8-checks-curriculum-reports.sql`.
- The question bank shows "Needs sight" but no "Add touch version" button: run `SQL/Migration 9 touch questions`.
- The Staff page says to run migration 12, or there is no "Download everything" button on a child's page: run `SQL/Migration 12 data protection`.
- The Staff page says to run migration 13, or there is no "Open the sign-in QR screen" button: run `SQL/Migration 13 strict curriculum and staff QR` (after migration 12).
- No "Open the curriculum design" button on the Curriculum page: run `SQL/Migration 11 curriculum PDFs`. If the button says the design "has not been uploaded yet", upload `PG.pdf`, `PP1.pdf` and `PP2.pdf` in Supabase under Storage > curriculum. The bucket is private, so only signed-in staff can open them.

## Backups

**Children's records (do this every week).** Supabase's free plan keeps no backups. The director downloads one from the Staff page (Data backup); the Overview reminds the director when the last one (on any computer) is 7 days old. Each backup is one file with every record, locked with a password. Keep the file and the password in separate safe places. To restore into a new, empty project: run `SQL/0-rebuild-from-empty.sql` (and newer migrations), then `python -I SQL/backup/make-restore.py <backup file>`, which asks for the password and each staff member's email and writes a restore file to run in the SQL Editor (delete it afterwards). The restore step has been tested on made-up data but not yet in a real Supabase project: try it once on a spare project.

**Database structure (after every new migration).**

Run the five read-only queries in `SQL/backup/` in the SQL Editor, download each result as CSV, then run
`python -I SQL/backup/make-rebuild.py tables.csv keys.csv code.csv security.csv data.csv` to refresh `SQL/0-rebuild-from-empty.sql`.

**Keeping the free database awake.** Supabase's free plan pauses a project after 7 days without use (for example over the holidays). Vercel calls `api/keepalive.js` once a day at 18:00 Kenya time (`crons` in `vercel.json`); it asks the database one small question with the public key and returns no data. The same run sends parents the 6 pm reminder. Add `CRON_SECRET` (any long random text) in Vercel: only the daily run can then call it, and without it there are no reminders. To check it: Vercel > the project > Settings > Cron Jobs.
It holds the structure, security rules and question bank, not learner records. Do this after every new migration.
