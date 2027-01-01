# Cody app

The web app the family uses on their phones. A Hono server and a React
frontend, in TypeScript, over one SQLite file. Decisions D14 to D20 in
`docs/ARCHITECTURE.md` explain why.

## Run it

Node 24 or later.

```sh
cp .env.example .env
npm install
npm run seed
npm run dev
```

Open http://127.0.0.1:5173. The seed adds two invented people, Alex and Sam. In
development, Settings has an "Act as" switch so one browser can be either
person.

## Run it for real with Docker

This is the copy the phones use. It runs the same way on your PC and on the
rented server, and it gives Cody its own machine on the tailnet named `cody`.

1. In the Tailscale admin console, create an auth key. Put it in `.env`:

   ```sh
   TS_AUTHKEY=tskey-auth-...
   CODY_PUSH_CONTACT=mailto:cody-gmail-address@gmail.com
   ```

2. Start it:

   ```sh
   docker compose up -d --build
   ```

3. Add each person, with the login Tailscale shows for them:

   ```sh
   docker compose exec cody node scripts/add-user.ts "Name" login@example.com
   ```

   Each new person gets a colour nobody else has. To pick one, add it as a
   third argument, such as `"#3f8f5a"`.

4. Open `https://cody.<your-tailnet>.ts.net` on each phone and add it to the
   home screen. Today shows a Getting started card until the person has
   done each step on that phone: tell Cody about the house if it is empty, add
   Cody to the Home Screen, turn on notifications, and answer Cody's questions. An iPhone delivers
   notifications only to Cody opened from the Home Screen.

After the first start, the Tailscale identity lives in `live/tailscale`, so
you can delete the auth key from `.env`. In the admin console, turn off key
expiry for the `cody` machine.

Everything the phones use lives in `live/`: the database, the push keys and
the Tailscale identity. To move hosts, stop the stack, copy `live/`, and
start it on the new host. The address stays the same, so the phones notice
nothing. Development uses `data/`, so it never touches the live copy.

No port is published to the host or the LAN. `tailscale serve` inside the
tailscale container is the only way in. On a Linux host, give the app's folder
to the container's user once: `sudo chown -R 1000:1000 live/app`.

## Backups

Every night at 3 a.m. Cody copies the database and push keys, encrypts them
with restic, and uploads them (D16). Backups are off until you configure them
in `.env`:

```sh
RESTIC_REPOSITORY=b2:<bucket>:cody
RESTIC_PASSWORD=<long random password, also in the family password manager>
B2_ACCOUNT_ID=<key id>
B2_ACCOUNT_KEY=<application key>
```

Lose the password and the backups can't be read by anyone, including you.
Settings, under Background jobs, shows whether last night's backup worked.

Development mode makes no backups, even though it reads the same `.env`.
That keeps invented data out of the family's backup history. To back up
development data anyway, set `CODY_DEV_BACKUPS=1`. Its snapshots carry the
tag `dev` and the host `cody-dev`. The live copy's carry `live` and `cody`, and
each copy prunes and restores only its own.

To back up now, or restore the latest backup:

```sh
docker compose exec cody node scripts/backup.ts
docker compose stop cody
docker compose run --rm cody node scripts/restore.ts --force
docker compose start cody
```

Restore refuses to replace an existing database unless you pass `--force`.
It restores the latest snapshot from the copy it runs in. In development,
`npm run restore -- --from live` restores the family's real data instead.

## Connect Google Calendar

Cody reads the calendars shared with its own Google account, read-only
(D19). It never signs in to a family member's account.

1. Copy the client ID and secret from the OAuth client JSON you downloaded
   from Cody's Google Cloud project into `.env`:

   ```sh
   CODY_GOOGLE_CLIENT_ID=<client_id>
   CODY_GOOGLE_CLIENT_SECRET=<client_secret>
   ```

2. Run `npm run google:auth`. Open the link it prints in a browser signed in
   as Cody.
3. Google says it hasn't verified the app. That is expected for Cody's own
   app: click "Advanced", then "Go to Cody (unsafe)", then "Continue".
4. The script prints `Saved data/google-token.json`. Open the Calendar page.

The token sits next to the database and goes into the nightly backup, so a
restore needs no new sign-in. For the Docker copy, sign in on the PC and copy
`data/google-token.json` to `live/app/`. The container can't receive the
browser's redirect. If Cody's Google password changes, Google drops the token
and the Calendar page asks you to run step 2 again.

Cody keeps no copy of the events. It asks Google each time, and keeps the answer in
memory for 30 seconds. An open Calendar page asks again every 30 seconds, and
again when you come back to it, so a change in Google shows within about a
minute. Google can push changes only to a public address, and Cody has none.

In chat, Cody has two calendar tools. `read_calendar` returns every event over
14 days at most, from today or from a date. `find_events` searches titles over
the next 12 months. The server reads that year from Google, keeps it in memory
for 10 minutes, and sends the model 20 short matches at most. Busy-only and
private events never match. The search is in `server/findEvents.ts`.

Tap an event to see its details: location, notes, guests, video link and how
it repeats. Cody asks Google for that one event when you tap it and keeps the
answer in memory for 30 seconds. Details never reach the database, the
backups or Cody's chat. An event on a calendar shared as free/busy only shows
as busy, and an event its owner marked private shows its time and nothing else.

## Show holidays and no-school days

The Calendar page shows holidays as a label under the day's heading, not as
an event. Holidays never count as overlaps. Both calendars below are public
data and carry no family details.

Do this in Google Calendar on the web, signed in as Cody. Not as yourself.

Public holidays:

1. Open https://calendar.google.com.
2. In the left column, next to "Other calendars", click "+". Click "Browse
   calendars of interest".
3. Under "Regional holidays", tick the family's country.
4. Open the Calendar page in Cody. The holidays show within about a minute.

Cody knows a holiday calendar by its ID, which ends in
`#holiday@group.v.calendar.google.com`. Its name does not matter.

No-school days, if the school publishes a calendar feed:

1. Find the feed on the school's website. It is a link that ends in `.ics`,
   often under "Subscribe" or "iCal".
2. In Google Calendar, next to "Other calendars", click "+". Click "From URL",
   paste the link and click "Add calendar".
3. In the left column, point at the new calendar, click its menu, then
   "Settings". Change its name to `No school`.
4. Open the Calendar page in Cody and check the next day off.

Cody shows every event from a calendar named `No school` as a day label. If
the feed also holds picture day and concerts, they become labels too. To show
them as ordinary events instead, give the calendar any other name.

A feed added "From URL" lags behind the school's website. Google fetches it
again on its own schedule, often hours apart and sometimes after a day or
more. Cody cannot make it fetch sooner. For a snow day or another late change,
check the school's own site.

## Chat with Cody

The round button on every page opens a chat with Cody. Cody answers from the
family's data and can add, assign and finish chores and edit notes. Every
change it makes shows on the History page, marked as Cody, and can be undone.

Chat needs `CODY_ANTHROPIC_API_KEY` in `.env`. Each chat runs on Haiku 5.5, Sonnet
5.5 or 5.6, or Opus 5.5 or 5.6, at a thinking level from low to max. The chip above
the message box changes it. Settings holds the default for a new chat, under "For
whoever runs Cody". The models and levels are in `shared/chatModels.ts`. No model
runs with thinking off, because the Agent SDK never sends that. Anthropic keeps
requests to Opus 5.6 for 30 days, and the picker says so. `CODY_CHAT_MODEL` picks the
model for plan drafts, break down and perks, and defaults to `claude-sonnet-5-5`.

The paperclip attaches photos, screenshots, PDFs, text files and Word files,
up to 25 MB each and 10 per message. A screenshot can also be pasted, and on a
computer files can be dropped on the panel. Photos shrink in the browser before
upload. The words of a text or Word file pass the never-store guard. Images and
PDFs can't be checked, so every file's contents are deleted after 30 days by
the `expire-chat-files` job. See `docs/DECISIONS.md`.

The history button in the chat header lists past chats. Search finds a chat by
any word in it, and each one can be reopened, renamed, pinned or deleted. Each
person sees only their own chats.

The agent is the Claude Agent SDK, locked down in `server/agent/chat.ts`:

- No shell and no files. Cody's tools in `server/agent/tools.ts` write through
  `repo.ts` like the app does.
- One built-in tool, `WebSearch`, and only in the chat. The topics of a
  [brief](#briefs) use the API's own web search, in a run with no family data. Tell Cody, chore steps,
  perk ideas, plan drafts, the Sunday reset and chat titles have no web access. `WebFetch` stays off
  everywhere. `server/agent/webSearch.ts` runs the never-store guard on every
  query, and drops any link from an answer that no search returned.
- No settings files, and a subprocess environment with the API key and none
  of the server's other secrets.
- The tools for chores, areas and pausing are in `server/agent/choreTools.ts`, and for plans and templates in
  `server/agent/planChatTools.ts`. `homeTools.ts` has dinners, stores, tags, perks and what Cody made, and `personTools.ts` has settings, briefs
  and the reset. What they share is in `toolParts.ts`. A new error that a person can act on goes
  in `SAYS_WHY` there.
- `withAsking` in `server/agent/asking.ts` wraps every tool that changes something. By the setting
  `chatAsks`, a change runs and the chat shows Undo, or it waits on a card for `POST /chat/changes`. A new tool
  that changes something needs a line in `CHANGES` there, and a test fails without it. What waits is in
  memory for a day, and a restart drops it.
- At most 10 turns per question. A cap per model of $0.10 on Haiku, $0.25 on
  Sonnet and $0.75 on Opus, set with `CODY_CHAT_BUDGET_HAIKU`, `_SONNET` and
  `_OPUS`. Both versions of a model share a cap. A timeout of 2 minutes, rising to 5 at the highest thinking level.
- Each question's cost goes into the `agent_runs` table. A question that
  searches costs more. One search on Sonnet came to about $0.07 in testing.

Messages pass the never-store guard before they are saved or sent. The
conversation lives in the database, so it moves and backs up with everything
else. "New chat" starts over without deleting the old messages.

## Chores and tasks

A chore repeats. A task is done once. Both are rows in `chores`, and cadence
`once` is what makes a row a task. Ask `isTask` in `shared/tasks.ts`, so every
screen agrees.

- A task has two optional dates, YYYY-MM-DD. `starts_on` is "Show from" and
  `due_on` is "Due by". `repo.ts` drops any other date from a task, and drops
  `due_on` from a chore that repeats.
- `due` on the API means ready to do. A task is ready from its "Show from" day
  until someone does it, so `due` can be true weeks before `dueOn`. Before that
  day, `closed` says when it shows.
- `nextDueOn` returns the "Due by" day. Lateness, the on-time and rescue
  points, the dice and the Calendar page all count from it. With no "Due by",
  a task falls due the day it first shows.
- `inNudge` decides which tasks the evening nudge and the morning brief name besides
  tonight's list. A task with a due day joins `taskNudgeDays` before it.
- `isFinished` is a task someone did. Lists leave it out, apart from the "Done
  for now" filter. It is never a duplicate in Tell Cody.

## Tonight's list

`docs/redesign/PLAN.md` has the rules, and this is where each one lives.

- `shared/tonight.ts` picks what fits an evening and says why. It is plain code with no
  model, so the same house gives the same list every time.
- `server/tonight.ts` sets the list once an evening, when somebody first asks for it or the
  nudge does. `evenings` holds each person's minutes and `evening_chores` what Cody picked.
  Both evenings are set together, so two people who look see the same chores.
- `GET /tonight` returns your list, what can wait, what nobody has, and the others' lists.
  Your minutes never go to anyone else.
- `who_does` on a chore is `owner`, `turns` or `either`. `turns_at` is when turns began.
- A chore that several people do, each for themselves, is one row for each of them with the same
  `shared_id`. `server/together.ts` makes, changes and removes them as one change. The routes and
  the chat's tools go through it. `repo.ts` writes one row, and undo works with that.
- `moved_to` puts one round on another day. The next rounds stay as they are.
- A slip, and what counts as one, is in `server/tonight.ts`. `slip_answers` holds the answers.
- `GET /week` is the seven days on Today. Events come from `GET /calendar`, because Google
  can be slow and tonight's chores must not wait for it.
- The nudge in `server/evening.ts` reads out the same list. It never picks chores itself.
- Every write about an evening answers with an `x-cody-undo` header. `sendUndoable` reads
  it, and `useDo` shows the strip with Undo.

`src/today/` holds the parts of Today, and `Evening` in `src/today/Frame.tsx` gives any page
the evening, the sheets and the strip.
Any name of a chore opens its card through `ChoreName`.

## Pausing the house

- `shared/pause.ts` says what a pause can stop, and `server/pause.ts` saves it.
- `pausedSpans` in `repo.ts` gives each chore the days it stands still, as `paused`. `isOpen` and
  `pastPauses` in `dates.ts` do the rest, so nothing else asks about a pause.
- `pastPauses` brings chores back over a week.

## The List and its views

- `shared/listView.ts` holds the filters, the order and the headings. The page and the tests
  use the same functions.
- `list_views` holds the views people save, for one person or for everyone. What is open on
  a device, and a change nobody saved, stay in `localStorage`.
- `shared/readLine.ts` reads one typed line for the Add box, such as "Buy wipes by Friday for
  Sam". It runs on the device and asks no model.

## The grocery list

- `shared/groceries.ts` says what every change does, in `applyOp`. The phone runs it at once and
  the server runs it again on what everyone else changed. Change a rule there and nowhere else.
- A change is one op: `add`, `check`, `edit`, `remove`, `restore`, `clear` or `unclear`. Its key is
  random. `grocery_ops` holds the keys that are done, so a phone can send one again safely.
- The key of an `add` becomes the item's own. When it joins an item that is there,
  `grocery_ops` keeps which one, so the phone's next change to it still finds it.
- `src/lib/groceries.ts` keeps the list and the waiting changes in `localStorage`. It has one
  request under way at most. `POST /groceries/sync` takes the changes and answers with the list,
  or with null when the phone has that version. An open page asks every 3 seconds.
- One bad change never holds up the rest. It comes back in `refused` with the reason.
- `shared/readGroceries.ts` reads "milk, eggs and 2 lb chicken", and `shared/grocerySections.ts`
  has the words for each section. Neither asks a model.
- Every write is one history entry. `groupChange` in `repo.ts` puts the check-offs of one trip in
  one batch, so they are one line with one undo.
- A bought item stays as a row. The days in `bought_at` say how long one lasts, for "Running low?".

### Without a signal

`public/sw.js` keeps the page and `/assets/`, and never an answer from `/api`. It works only on a
build, because Vite serves other files. To try it, run `npm run build`, start the server with
`CODY_DEV=1`, open it once, wait five seconds and turn the network off in the browser.

## Dinners

- `shared/meals.ts` has the shapes and the rules both sides use: who gets offered on a tired
  evening, what the dinners need, and what Cody may say about food.
- `server/meals.ts` holds the reads and writes. `meals` has the family's usual dinners. `dinners`
  has one row for each day that ever had a plan, with `kind` null while the evening is open.
- `setDinner` is the one write to the plan. `planDinner` swaps two evenings when the dinner is on
  another one. `easierTonight` is "Too tired?".
- `lastOn` is the last day a dinner was planned, up to today. Nothing records if it was made.
- `server/agent/dinners.ts` has two runs: `suggestDinners`, kind `dinners`, and `fillInMeals`, kind
  `meals`. Each has 1 turn, no tools and $0.10 at most. Neither saves anything but its cost.
- `roomByDay` gives how full an evening is as one word for the whole house. Never send the model
  one person's minutes.
- `cleanIdeas` checks every suggestion, also in the Sunday reset. It drops an evening that is
  taken, a dinner that names an avoided food, and a reason about a person.
- The Sunday reset proposes dinners as changes of kind `dinner`. Its history entry keeps the ids of
  the entries it made, and `undoReset` in `undo.ts` takes back what is left of them.
- `Needs` in `src/meals/Needs.tsx` asks what is in the kitchen. Only its button writes to the
  grocery list.
- `DinnerLine` in `src/meals/Tonight.tsx` is on Today.

## Tasks nobody owns

A task with no person, and no area owner to fall back on, belongs to nobody. It
shows to everyone until someone takes it.

- `isUnowned` in `shared/tasks.ts` is the one test for it. `upForGrabs` lists
  the ones that are ready, the soonest due first.
- `GET /summary` returns them as `upForGrabs`, the same for everyone. Today lists them
  under "Nobody has these yet".
- "I'll take it" is `POST /chores/:id/take`. `takeTask` in `repo.ts` checks that
  nobody has the task, then sets the person through `updateChore`. If someone
  has it or did it, the answer is 409 with a sentence that names them.
- `TakeButton` in `src/components/TakeButton.tsx` is the button on its own. Pass
  it to `ChoreRow` as `action`, or use it in any other list of tasks.
- The evening nudge adds these tasks for everyone, on each person's own
  `taskNudgeDays`. A nudge about one of them and nothing else has "I'll take
  it" in place of Start. "Later" brings it back only while nobody has the task.

## Plans

A plan is an event with a date, and the tasks to do for it. A task in a plan is
an ordinary row in `chores` with a `plan_id`, so points, steps, sessions and
"I'll take it" work on it with no code of their own.

- `server/plans.ts` holds the reads and writes. `createPlan` takes the plan and
  its tasks and saves them all or none. `updatePlan` moves the tasks when the
  event moves. `archivePlan` and `restorePlan` take the tasks along.
- A chore on the API carries `plan`, null outside a plan. It holds the plan's
  `id`, `title`, `eventOn` and `endsOn`, and the task's `dueOffset` and `showDays`.
- `dueOffset` counts days from the event's first day, negative for before. Null
  means an exact date. `showDays` is how long before its due day it shows, 7 at
  first. `repo.ts` works out `starts_on` and `due_on` from them and stores both,
  so every rule about dates reads the same two columns as for any task.
- To push a counted task back by N days, write `dueOffset` plus N. A new `dueOn`
  on its own turns it into an exact date.
- `PLAN_TASKS_SHOW` in `shared/plans.ts` says which lists show a plan's tasks,
  and `showsIn` reads it. Change the layout there. `planCard` in the same file
  decides when a plan shows on Today and what is on its line.
- `closed_at` is set on a plan that is over and settled. `closePlan` in
  `server/closePlans.ts` sets it, keeps the tasks named in `keep` and drops the rest.
  `reopenPlan` takes that back, for undo. A closed plan takes no tasks and no changes.
- The `close-plans` job runs on every tick. It closes a plan that is over with nothing
  left, and one with no answer for `ANSWER_DAYS`.
- `isLeftover` in `shared/plans.ts` is a task whose day passed before its plan was over.
  The server never marks one `due`, so every list of what is ready leaves it out.

### Cody drafts a plan

"New plan" on the Plans tab, or the chat, turns a sentence into a list of tasks.
A person looks it over in one sheet, and only their save writes.

- `draftPlan` in `server/agent/draftPlan.ts` is the run. It takes who asked, or
  null for a scheduled job, and `{ text, eventOn, endsOn }`. It returns a
  `PlanDraft` and saves nothing but its cost, as kind `plan`. It gets 3 turns and
  $0.15, and a real draft costs about 2 cents on Sonnet.
- It uses the chat's lock-down. `planTools` in `server/agent/tools.ts` holds its
  only tools: `list_tags`, `find_events`, `list_open_work` and
  `list_plan_templates`. They only read, and each works once in a run.
- `cleanDraft` checks the answer. It keeps 25 tasks at most, drops tags and people
  that don't exist, and breaks circles of waits. A day that isn't real, or has
  passed, becomes null.
- The chat's `draft_plan` tool needs the day, so the chat asks when it doesn't know
  it. It starts the same run, once for each message.
- `PlanReviewForm` in `src/components/PlanDraft.tsx` is the sheet. It takes any
  `PlanDraft` through `startReview(draft, fromCody)` in `src/lib/planReview.ts`.
  With `fromCody` false, the save goes in the history as the person's own.
- `POST /plans` takes the tasks with their steps and waits. `savePlan` in
  `server/plans.ts` saves it all as one batch, so one undo removes it. It takes 50
  tasks at most, so there is room to add some.
- A person who gets several tasks gets one notification.

### Plan templates

A template is a list of tasks with days counted from an event. It has no dates and
no people. `plan_templates` and `plan_template_tasks` hold them, and `server/planTemplates.ts`
reads and writes them.

- `due_offset` counts from the event's first day, or from its last when `from_end`
  is 1. So "1 day after" fits an event of any length.
- `draftFromTemplate` in `shared/planTemplates.ts` turns one into a `PlanDraft` with
  no day. The review sheet asks for the day. No model is involved.
- A plan carries `template`, the one it came from, or null. `POST /plans` takes
  `templateId`, and `PlanDraft` and `PlanReview` carry it there. It is null while the
  template is removed, and undo brings it back.
- `saveAsTemplate` saves a plan as a new template. `changesForTemplate` lists what
  the plan would change in its own template. `updateTemplateFromPlan` does that, apart
  from the changes named in `leaveOut`. All three read the plan's tasks as they are,
  so call them before you remove any.
- `SaveTemplate` in `src/components/Templates.tsx` is the form for both. Put it in a
  sheet.
- Tasks match by title. A day that moved because an earlier task ran late goes back
  to where it was, from the moves in the history. A task due on the day the plan was
  made keeps the template's day, if that day had already passed.
- `planLibrary` is what `list_plan_templates` returns: every template and the last 20
  past plans by title and kind. Only the kinds the model asks for come with tasks.
- `cleanDraft` adds a sentence to the note when Cody used a template and didn't say.
- `server/starterTemplates.ts` holds the six starters. A migration writes them once,
  so never change that file.

### Cody offers a plan for an event

The `plan-offers` job reads the calendar once a day and offers a plan for trips,
birthdays, holidays, visitors and school events.

- `server/offerJob.ts` is the job. It runs at 5 a.m., or an hour before the
  earliest morning brief if that is sooner. Code drops seen events, holiday labels,
  titles that look like a secret, and anything that repeats more than once a year.
- `sortEvents` in `server/agent/sortEvents.ts` gives what is left a kind, or none.
  It is one Haiku call with no tools, 1 turn, $0.02 and 100 titles at most. A real
  call costs under $0.001. It goes in `agent_runs` as kind `offers`.
- `server/offers.ts` holds the reads and writes. `event_offers` has a row for each
  event Cody looked at, with no title. Every read joins the rows to
  `calendar.yearAhead()`, so a deleted or moved event shows at once.
- A row follows one event, and every year of a repeating one. When the next year's
  comes into view, the row starts afresh with the kind it had.
- `offersShown` decides who sees what, two at most. `event_offer_people` holds who
  said "Not this one" and whose brief named it.
- `POST /plans` takes `offer`, and `settleOffer` ties the plan to its event in the
  same batch. A second plan for one event answers 409 and saves nothing.
- With "Draft a plan", the job stores a `PlanDraft` on the row, two a day at most.
  It tries a list three times, and then leaves it to the button.
- `movedTo` compares a plan with its event on the calendar now. Only
  `POST /plans/:id/moved` moves it.

## Waiting for another chore

A row in `chore_waits` says that `chore_id` can't start until `waits_for_id` is
done. Either end can be a chore or a task.

- Every chore on the API carries both sides. `waitsFor` is what must finish
  first, and `holdsUp` is what can't start until this is done. `waiting` is true
  while something holds it up, and `due` is then never true. So a list that reads
  `due` needs no code for waits. "Not due" doesn't mean done. Ask `isDoneForNow` in
  `shared/tasks.ts` for that.
- `withWaits` in `repo.ts` holds the rules for what counts as done. A task counts
  once. A repeating chore must be done since the waiting one was last done, or
  since the link was made.
- `addWait` and `removeWait` write one link each, with a history entry and undo.
  They join a batch, so `inBatch` can save a list of tasks and the waits between
  them as one change. `addWait` refuses a circle and names the chores in it.
- `movesBehind` in `shared/waits.ts` works out which tasks move when one runs
  late. It only reads, so the page uses it too, to ask before a due day changes by
  hand. `completeChore` and `updateChoreAndWaiting` make the moves.
- `late_days` on a link counts how late the first task has run. A waiting task
  moves only when its largest count grows, so two delays never add up. A new due
  day set by a person starts the counts again. Pass `lateDays` to `updateChore`
  when the change isn't a person's choice.
- `waited` on a repeating chore holds the days it spent waiting. `nextDueOn` moves the
  round that came due meanwhile later by that many days, so they never count as late.
  `waitedSpans` in `repo.ts` works them out from the links, the completions and the
  history.
- `isTight` is a plan's task that a delay pushed against its limit.

## One action, many changes

`inBatch` in `repo.ts` runs several writes in one transaction and gives their
history entries one `batch_id`, the id of the first entry. The history page shows
only that first entry, with one undo. So the write that names the action goes
first. A batch inside another joins it, and a batch of one is an ordinary entry.

Undo takes a batch back last change first. It refuses if anything in the batch
changed again since. A batch that starts with a plan is different. Undo replays
only the plan's own change, which carries its tasks with it, so a task someone
did in between doesn't block it.

## How often a chore repeats

| Choice                        | When it falls due                                             |
| ----------------------------- | ------------------------------------------------------------- |
| Daily                         | The day after it was last done                                |
| Every N days, 2 to 30         | N days after it was last done. Every 30 days reads as Monthly |
| Weekly                        | 7 days after it was last done                                 |
| Every Tuesday, or another day | On that day each week                                         |

- A chore on a set day stays due until someone does it. Done early, on Monday
  for a Tuesday chore, it still falls due on Tuesday. A new one waits for its
  first day.
- `nextDueOn` in `server/dates.ts` decides when every chore falls due. The due
  check, freshness, the Calendar page and the on-time point all use it.
- `weekday` is 0 for Sunday, as in JavaScript. It is set only on a weekly
  chore, and `repo.ts` clears it when the chore stops being weekly.
- A repeating chore always runs, runs between exact dates (`starts_on` and
  `ends_on`, YYYY-MM-DD), or runs for a season every year (`season_from` and
  `season_to`, MM-DD). Both ends count. Null means no limit. `repo.ts` refuses
  exact dates and a season on one chore.
- Outside those days a chore is never due and never late, and `closed` on the
  API says when it opens. A round that came due before it opened moves to the
  day it opens, or to its first set weekday after that.
- Any repeating chore can be flexible, "or so". A flexible chore shows fresh,
  soon or due, and never shows as late.

## Tell Cody about the house

Someone says everything on their mind on `/tell`, for one line or for half an hour. Cody
asks a few questions at most, shows what it found by area, and one button saves all of
it. Checking each thing comes later, on `/check`.

- The page is `src/pages/TellPage.tsx`. It shares its talking and question steps, its
  session store and its stream with the Sunday reset: `TalkStep`, `TalkQuestions`,
  `useTalk` and `lib/talkSession.ts`. On the server both use `runTalk` in
  `server/agent/talk.ts`, and `server/agent/answers.ts` to read the answer.
- What people said is never in the database, the history, the log or `agent_runs`, as in
  the reset. `tests/tellCody.test.ts` looks for it in every table and in the log.
- `POST /tell/step` runs `tellCody` in `server/agent/tellCody.ts`. Its tools, `tellTools`,
  only read. It gets 4 turns, 3 times the chat's dollar cap for the picked model, and the
  chat's deadline plus 4 minutes. It asks once, 5 questions at most.
- `cleanTell` checks every id and day in the answer, drops what repeats, and moves what
  Cody has already to a list. The model matches by meaning, and the server matches by
  title.
- `POST /tell/finish` saves everything in one transaction, in `server/tell.ts`. It skips
  what is in Cody by then. The session's random id makes a save that is sent twice count
  once. A chore with no day of its own gets a first day from `spreadStarts`, so 40 chores
  don't land on one evening.
- The save is one history line. Its undo takes back only what nobody has checked, changed
  or done.

A dump of 75 invented lines took 41 seconds and 8 cents on Sonnet 5.5 at High. It got 79
of 80 things right and missed one.

### What Cody made

Chores, areas, plans and notes each store where Cody made them (`made_from`), for whom,
what it guessed, and when a person checked it. `shared/made.ts` has the shapes and the
rules.

- `Actor.from` in `repo.ts` says where Cody is. Set it on every new way for Cody to make
  something. `tell` and `chat` start unchecked. `reset` and `plan` start checked, because
  a person approved each one on screen.
- A change a person makes in the app counts as checking. A change Cody makes doesn't, and
  neither does marking it done.
- `staysQuiet` is an unchecked chore from `tell`. The evening nudge, the notices about new
  chores and the briefs leave those out.
- `server/check.ts` keeps and removes, for the `/check` page. Every tap is a history line
  with an undo.
- An area can be removed, but only from `/check` and by undo. Its chores stay, with no
  area.

## The Sunday reset

Two people talk about the coming week with the phone on the table. Cody asks about
the gaps, proposes changes, and saves what they approve. The menu
opens it, and so does the push on Sunday.

- `shared/reset.ts` holds the shapes, the limits and the words for each change.
  `resetWeekOf` decides which week a reset plans: the coming one from Thursday on.
- What people said is never in the database, the history, the log or `agent_runs`.
  `src/lib/talkSession.ts` keeps it in `localStorage` for a day at most, and each step
  sends it again. A test looks for it in every table and in the log. Keep it that way,
  because the database goes into the backups.
- `POST /reset/step` runs `planWeek` in `server/agent/planWeek.ts`. It answers with
  questions or with changes, as data. Cody asks once, and once more at most. The run
  uses the chat's lock-down, `resetTools`, 4 turns, the chat's dollar cap for the
  picked model, and the chat's deadline plus a minute. A real step costs about 4 cents
  on Sonnet.
- `list_notes` is not one of its tools, because a model could ask it for sensitive
  notes.
- The answer is a stream, so a phone doesn't drop a quiet connection. Closing the page
  stops the run.
- `cleanChanges` checks each id and day. A chore changes once at most. The page then
  sends back the values Cody saw, and `finishReset` in `server/reset.ts` refuses the save
  if one of them has changed since.
- `finishReset` saves everything in one transaction, as Cody working for the person.
  Each change has its own history entry and undo. A random session id makes a save
  that is sent twice count once, in `weekly_resets`.
- "This time only" is `agreeHandoff` in `server/handoffs.ts`: an accepted handoff with
  no ask, which undo can take back.
- The week's note is an ordinary note. `notesForAgent` gives Cody only the newest one.
- If the words hold something the never-store guard refuses, nothing is sent. The page
  selects the words so a person can take them out. The server checks again.

Listening is in `src/lib/listening.ts`. `Listener` starts a new speech session when
the browser ends one, and `SpeechLog` joins the words without losing or repeating any.
The comment at the top says what Chrome and Safari each do. A real phone is the only
full test.

## How chores pay points

Points and perks are off for each person until they turn on `showPoints` in Settings.
Points are earned and saved for everyone either way.

- On the server, ask `showsPoints(db, userId)` in `repo.ts`. The chat, the History page,
  the answer to "done" and every perk notice go through it.
- In the frontend, ask `useShowsPoints()` in `src/lib/session.tsx`. `usePages()` uses it
  to leave out a page with `needsPoints`, and Settings to leave out a setting with it.
- `perkUsed` is the one perk notice that still reaches someone who has them off, because
  the perk may need them.

With it on, every chore shows a points chip. Tap it to see the receipt: one line each for
effort, size, on time, rescue and each tag that pays, then the total. The
value depends on who looks, because only someone other than the owner gets the
rescue line. The Perks page explains the rules under "How points work".

- `server/bounty.ts` builds the receipt. The numbers live in `shared/points.ts`.
  The client renders the lines it gets, so a new kind of line needs no UI.
- `listChores` takes the id of the person looking. Pass null for nobody in
  particular, which drops the on-time and rescue lines.
- `completeChore` adds together and welcome back, which only a completion can
  earn. It saves the total in `points` and the lines in the history entry.

## Tags

A chore can have any number of tags. "Change the tags" in the List's filters
lists them. Each tag can add 0 to 3 points, and can put its chores first in the lists
and the nudge.

- `tags` holds the tags and `chore_tags` links them to chores. A chore write
  takes `tagIds`, the whole list, and refuses an id that doesn't exist.
- Read a chore's rules through `goesFirst` and `isMinimum` in
  `shared/tags.ts`. Never match a tag by name, because people rename them.
- "Minimum" is the one built-in tag. It is always on the evening list, whatever
  time somebody has. Its points and color can change. `repo.ts` refuses to rename it,
  delete it, or turn off "goes first".
- `bounty.ts` pays the tags in the order the chore shows them and stops at 3
  points for all of them.
- Deleting a tag archives it and keeps its links, so undo puts it back on the
  same chores.
- The agent reads tags with `list_tags` and uses them in `add_chore`. It has no
  tool that makes one.

## Stock the perks store

Perks come in two kinds. A standing perk is on sale until someone retires it.
An offer is on sale only for its window: today, this Monday-to-Sunday week, or
this calendar month, in the family's timezone. The store checks the window on
every request, so an offer drops out when it ends. No job runs and no row is
deleted, so past offers stay as history.

- "Add a perk" adds a standing perk.
- "Ask Cody for perks" proposes 3 perks for a day, 4 for a week or 5 for a
  month. An idea such as "something outdoors" is optional. Cody mixes perks
  from the library with new ones. You untick, rename or reprice, then confirm.
  Nothing saves before that.
- "Past perks" lists every perk not retired, with how often it was bought.
  "Offer again" puts one on sale for today, this week or this month, without
  Cody.

How the proposal run works:

- `server/agent/stockPerks.ts` uses the chat's lock-down. Its only tools are
  `list_perk_library` and `points_pace`, so it can't write. It gets 2 turns
  and $0.10.
- Prices come from each person's points per day over the last 4 weeks, so
  they follow any change to how points are earned.
- The family setting "Most a perk may cost in money" caps what Cody suggests.
- Confirming saves through `perks.offerPerks` in one transaction. Each offer
  gets a history entry and can be undone. One title the never-store guard
  refuses saves none of them.
- The rest of the family gets one push per new set if they turned on "Tell me
  about new perks". It starts off.

## Own a perk, then use it

A perk goes from bought to owned to used. Buying it spends the points, and the
perk waits under "Your perks" on the Perks page and "My perks" on the Me page.
Tapping Use tells the rest of the family it's time to honor it. Nobody approves
a use.

- A purchase is a negative `points` row with reason `perk`. Its `used_at` is
  null while the perk is owned.
- Only the owner can use a perk. `perks.usePerk` writes a `perk_use` history
  entry, which undo reverses.
- A used perk can't be refunded. Undo the use first, then the purchase.
- Retiring a perk or changing its price doesn't touch perks people own.
- The setting "Tell me when someone uses a perk" turns off the push.

## Hand a chore to someone for one round

"Ask Sam" on a chore's card asks someone else to take one of your chores this time.
They answer from the push or from Today. If they take it, it's theirs until someone marks it done, and then it
goes back to you.

- A row in `handoffs` is asked, accepted, declined, cancelled, returned or
  done. Asked and accepted are open, and a partial unique index allows one
  open handoff per chore.
- Only the person who carries the chore can ask. Only the person asked can
  answer. The asker can cancel before an answer, and the taker can give it
  back.
- While a handoff is accepted, `effectiveAssigneeId` is the taker. So the
  chore shows on their evening, in their reminder and in their on-time points.
- `completeChore` closes an open handoff, and undoing the completion reopens
  it.
- `server/handoffs.ts` writes each step with a history entry. Each step has
  its own reverse, so none is in `isUndoable`.
- The ask's push has "Take it" and "Not this time" buttons. Every handoff push
  follows the "Tell me when I'm assigned a chore" setting.

## Break a chore into steps

"Break it down" on a chore opens a step editor. Pick a detail level, and Cody
proposes a few, some or many small steps. You edit, reorder and delete them,
then save. In chat, "Break down the garage" shows the same editor under
Cody's answer.

- The button's run in `server/agent/breakDown.ts` uses the chat's lock-down
  with no tools at all. It gets 1 turn and $0.05.
- The chat's `break_down_chore` tool only proposes. It writes nothing.
- Saving goes through `repo.saveChoreSteps`, with the never-store guard and a
  history entry. The first step becomes the chore's first step unless one is
  set. The save can be undone from History.
- Ticking every step does not complete the chore. You mark it done.
- A tick counts until the chore comes due again. Ticks from before the last
  completion stop counting then, so nothing needs a scheduled job to reset
  them.

## Briefs

Cody writes each person a morning brief and a weekly brief. A scheduled brief also sends a
notification. It says only that the brief is ready, and leads to that brief.

| Address           | What it is                                                               |
| ----------------- | ------------------------------------------------------------------------ |
| `/brief`          | The newest brief. `?morning` and `?weekly` pick one                      |
| `/brief/:id`      | One brief. It is live only when it is the newest and still describes now |
| `/brief/all`      | All earlier ones by month, with a search                                 |
| `/brief/settings` | What somebody chose. `shared/briefs.ts` lists everything they can choose |
| `/?brief`         | From old notifications. It leads to `/brief`                             |

| Mode            | What happens                                                                                    |
| --------------- | ----------------------------------------------------------------------------------------------- |
| On              | Written on the person's days, at their time. A morning brief more than 3 hours late is skipped. |
| Only when I ask | Nothing on a schedule. The page has a button.                                                   |
| Off             | Nothing, and no line in the chat.                                                               |

A person can ask for 5 briefs and try 10 samples a day. Briefs use `CODY_ANTHROPIC_API_KEY`.
`CODY_BRIEF_MODEL` is the model for whoever picked none, default `claude-sonnet-5-5`. It takes
one of the models in `shared/chatModels.ts`.

| File                    | What it does                                                            |
| ----------------------- | ----------------------------------------------------------------------- |
| `shared/briefBlocks.ts` | The blocks and the cards, reading the model's text, and both as words   |
| `server/briefForms.ts`  | What each person chose: reading, saving, undo and the days              |
| `server/briefFacts.ts`  | The facts for one brief, with only the parts that are on                |
| `server/briefCards.ts`  | The cards, from the same data                                           |
| `server/briefTopics.ts` | The web search for topics and this day in history, in runs of their own |
| `server/briefExtras.ts` | The ideas and something fun, in a small run that knows next to nothing  |
| `server/briefs.ts`      | Writing one, samples, what the page shows, and the jobs                 |
| `server/pastBriefs.ts`  | Reading saved ones. Every query has the person in it                    |
| `src/brief/`            | `Cards.tsx` only shows, `Live.tsx` is for today, `visuals.tsx` draws    |

A brief is one call to the Messages API with no tools. A person can write the whole prompt, so
no safety is in the prompt:

- `briefFacts.ts` never reads a part that is off. It never includes a sensitive note, a food to
  avoid, a place, or a name beside something somebody did or left. Under "waiting" it lists the
  person's own and what nobody has. `briefCards.ts` follows the same rules.
- `readBlocks` turns the model's text into headings, paragraphs and lists. A marker such as
  `[[weather]]` places a card only when that part is on. Tags, pictures, tables, addresses and
  other markers become plain text or drop out. The page never makes a link or HTML from it.
- The run for topics gets the topics and the date. It has web search and nothing else. The run
  that writes the brief gets what it found as text. The links come from the search results.
- The run for ideas gets the date, the weather, the free hours and what somebody likes. It never
  gets an event, a name, the town or the timezone.
- Each brief and each sample passes the never-store guard, with every word on its cards. So do a
  prompt, the topics and the kind of ideas.
- Code drops a sentence that promises that a food is safe.

To add a card, add its part to `BRIEF_PARTS` and `CARDS` in `shared/briefs.ts`, its shape, title and
words in `shared/briefBlocks.ts`, its maker in `server/briefCards.ts`, and what it looks like in
`src/brief/Cards.tsx`. The type check asks for each of them.

`GET /briefs/mine` gives a person their own choices, and `GET /briefs/read` their own briefs. No
route gives either to anyone else. The history keeps the choices for undo and says only that
something changed. Only the owner can undo it. A null in `brief_forms` means "as Cody does it".
Keep it so, because then a change to Cody's instructions reaches everyone who didn't write their
own.

With "Plain text", `blocks` is null and the model gets what it got before cards. Then code adds
dinner, the weather and a new plan offer after the text from Cody's instructions. In every other
brief they are facts. A saved brief can name calendar events, so those titles reach the
database and the backups, as they do when you ask about the week in chat.

Each call's cost goes into `agent_runs`, so [What Cody costs](#what-cody-costs) counts it. The
Messages API reports tokens and not dollars, so the prices are in
`shared/chatModels.ts`, and the price of a search is in `shared/briefs.ts`. Update them there when Anthropic's change.

## What Cody costs

`server/costs.ts` does the sums for the page at `/costs`, in SQL, from `agent_runs`. Days and
months are the family's. Each has its own start and end, so a day the clocks change is whole.

| Path                      | What it returns                                                                   |
| ------------------------- | --------------------------------------------------------------------------------- |
| `GET /agent/spend`        | This month's total and the limit, for the card in Settings                        |
| `GET /agent/costs`        | `from` and `to`: totals, one row for each day, and the split by kind and by model |
| `GET /agent/costs/months` | The last six months                                                               |
| `GET /agent/costs/runs`   | Single runs. Takes `kind`, `model`, `end`, `sort`, `dir` and `limit`, up to 1,000 |

- None of them sends who asked, or takes a person as a filter.
- None sends the `error` column. The page says how a run ended from its `outcome` code, in
  `outcomeName`. A new outcome needs a line there.
- A new `kind` in `recordRun` needs a name in `RUN_KINDS` in `shared/costs.ts`.
- `paceOf` needs 7 full days, and runs on 3 of them. It counts from the first run ever, so a
  start in the middle of a month doesn't look cheap.
- `server/costAlerts.ts` looks at the total every 15 minutes, from 8 a.m. to 10 p.m. The table
  `cost_alerts` remembers which notification each person had in which month.

## Notes

- A note with no `owner_id` is what Cody knows, and everybody sees it. One with an owner is that
  person's own, and only they see it until `shared` is 1.
- `SEES` in `server/notes.ts` is that rule, in SQL. Every read of one note goes through `getNote` with the
  person who asks. `listNotes` has no own notes in it at all, so a new caller can't leak one.
- `listHistory` leaves out lines about a note the person can't see, and `undo` says they aren't there.
- An own note saves itself. Changes of its words within 10 minutes join one line in the history.
- `server/sortNotes.ts` sorts a note after it is saved, by the setting `noteSorting`. `sortWords` in
  `server/agent/noteRuns.ts` is one turn with no tools. What it finds waits in `finds` on the note, and only the
  owner gets it. A find is `private` when the model says so or when it names somebody here, and those
  are never made without a tap.
- `askNotes` answers a question from the 60 notes that fit it best.
- A note can come back on a day (`back_on`), keep somebody's place (`left_off`), or go to the next reset by
  name (`for_reset`). `notesToday` is what Today, the morning brief and the chat tool `notes_today` read.
  The rules about days are in `shared/notes.ts`: what is back, what is old, and what the weekend asks.
- `kept_at` is when somebody last said to keep a note. Like `finds`, it is no change to the note, so it
  has no line in the history.
- A note's photos are in the table `note_photos`, as bytes, so the nightly backup has them. They come in through
  `POST /chat/attachments`, like the chat's files, and `server/notePhotos.ts` copies them. `getNote` decides who
  sees one. `readPhoto` is one turn with no tools, and only after a tap. What it read is in `words`.
  `dropPhotosJob` deletes removed ones after 30 days.
- `chore_id` is the chore a note is for. `ChoreNotes` shows a person's notes on the chore's card and page.
- `openChat` in `src/lib/openChat.ts` hands words and a note from a page to the chat. `useCodyButtons` says
  where the person wants the result of a button with a spark. Use both for a new one.
- The chat has `find_my_notes`, `notes_today`, `add_note`, `edit_note`, `keep_note`, `take_suggestions`,
  `read_note_photo` and `delete_note`. They do what the page does.
  The page's address holds the open note, and the chat sends its number.

## Feedback from the app

The Feedback tab files issues in this repository with the label `feedback`. To turn it on:

1. On GitHub, open Settings, Developer settings, Fine-grained tokens. Make a token for this
   repository only, with "Issues: Read and write" and nothing else.
2. Put it in `.env` as `CODY_GITHUB_TOKEN`, and the repository as `CODY_GITHUB_REPO=owner/name`.
3. Start Cody again.

Screenshots stay out of GitHub, because this repository is public and they show the family's
data. They are files in the data folder, `live/app/feedback/` for the Docker copy, and the issue
says their names. No backup has them. `followUp` deletes one once every issue that names it is closed.

In the chat, `draft_feedback` writes the same kind of draft and sends nothing. The person sends it
from the card, with the same check.

A token ends after a year at most. Feedback then waits in the database, and the log says "Feedback
waits for GitHub". With a new token, the next run of the job sends it. To see what people asked for:

```sh
gh issue list --label feedback
```

`server/agent/feedback.ts` writes the draft. `server/feedback.ts` checks what a person approved,
saves it, sends it, and tells the writer when it is live. Close an issue as "not planned" when it
won't be built, and nobody gets a notification.

## The family guide

`guide/guide.md` is the user guide, written for the family. Cody's chat reads
it through the `read_guide` tool, so asking Cody "how do I..." answers from
the same words. `npm run guide` builds it into `../docs/guide.html`, one page
with every screenshot inlined, to send to a phone before Tailscale is set up.

- Change the guide whenever a page or button changes, then run
  `npm run guide`. A test fails while the page is out of date.
- Put no family data in it. Its people and chores are invented.
- Take screenshots only from a copy on invented data. Seed a scratch database
  and run with `CODY_DEV=1`, `CODY_DB_PATH` and `CODY_DATA_DIR` pointing at a
  scratch folder. Never use the live copy. Save them in `guide/images/` as
  WebP at phone width.

## The weather, and where a device is

`server/weather.ts` and `server/outlook.ts` ask the services. The town is in the database. The
place of a device is not, and must never be.

| Path                     | What it does                                                               |
| ------------------------ | -------------------------------------------------------------------------- |
| `GET /weather/hours`     | The hours in the family's town, for the card on today's brief              |
| `GET /weather`           | Now and the seven days in the family's town. `/weather/page` has the page  |
| `POST /weather`          | The same for a device. The body has `device`. So does `POST /weather/page` |
| `/weather/rain`          | The rain since October 1. GET for the town, POST for a device              |
| `/weather/radar`         | The radar's times, its map and the dot. GET and POST as above              |
| `GET /weather/radar/:id` | One radar picture. The name is random and says nothing about the place     |
| `POST /weather/forget`   | Drops the answers for a place, when the device leaves it                   |

- `device` is `latitude`, `longitude` and `age` in milliseconds. An age, because the clock of a
  phone can be wrong. `POST /chat` takes it too, for that one answer.
- An answer has `device` with the nearest town and its timezone when it is for a device. `town` is
  always the family's. `home` has the days in the family's town, for the hint on a chore.
- `src/lib/devicePlace.ts` is the browser's half. It keeps the place in `localStorage` and decides
  when to look. Only `look(true)`, after a tap, may make the browser ask for permission.
- `src/weather/deviceWords.ts` has all the words about it. `tests/devicePlace.test.ts` searches a
  real database file and the server's output for the place.
- `shared/skyWords.ts` has every sentence about rain, snow and wind. `src/weather/fallCharts.ts` turns
  a forecast into the one chart for all three.
- `server/snowAlerts.ts` runs once an hour during the day, and at 6 PM. It asks for a forecast only when
  somebody has "Tell me about snow" on. `snow_alerts` has the times of the snow each person heard about.
- `npm run outlines` downloads Natural Earth's maps and makes `server/outlines.json.br` again.
- `npm run towns` downloads GeoNames' lists and makes `server/towns.tsv.br` again.

A browser gives its location only over HTTPS, or on `localhost` and `127.0.0.1`. `tailscale serve`
has HTTPS.

## Add a page

1. Write a component in `src/pages/`. Wrap it in `<Page title="...">`.
2. Add one entry to `src/pages/registry.tsx`.

The router, the phone's bar and the menu all read the registry, the last two through
`usePages()`. The menu is `src/components/Menu.tsx`. It is a sheet on a phone, and always
open down the left on a computer. `nav` picks the group a page has there: `home`, `cody` or
`you`. Pages keep the order of the registry. Keep `nav: "bar"` to two pages, because the
phone's bar holds them next to Add, Menu and Cody. A details page is `hidden`, and `parent`
says which page in the menu stays lit. Give a long title a `short` name for the menu. An address that moves gets a line in `movedAddress`, so old
links and notifications still land somewhere.

## Add an action that runs Cody

Every button that runs the agent uses `CodyButton` from
`src/components/ui.tsx`. It shows the spark, Cody's mark, and a shared tint.
Its aria-label and tooltip end in "(uses Cody)". The spark tells the family
which taps cost money, so a paid action on a plain button is a bug.

- Free actions next to it, such as a confirm or Start over, stay plain buttons.
- Show no price. The cost of one run depends on its turns.
- Keep the spark when the API key is missing, so people learn it early.
- Never use a coin or $ glyph. Chores already pay points.
- Show `CodyLegend` once where people first meet the spark.
- A settings toggle that turns on a background run also gets the spark.

## Add a theme

Read `DESIGN.md` first. A theme is one CSS file in `src/themes/`, one entry in
`src/themes/registry.ts`, and any fonts it needs from Fontsource. Components
use tokens only, and `npm test` checks every theme's contrast in light and
dark. What a theme draws with code is in "Special touches" in `DESIGN.md`. A theme never
changes the layout.

## Add a setting

Add one entry to `SETTINGS` in `shared/settings.ts`. The settings page, the
family default and each person's override all come from that list. The
entry's `group` picks its section on the Settings page. Use `admin` for
something only the person who runs Cody needs, such as the chat model. Those
sit in a closed section at the bottom. `look` settings are on the Themes page instead, and
each one needs a control of its own there. `personal: true` leaves out the family
default, for a setting nobody should make for someone else.

## Rules for the server

- Every write goes through `server/repo.ts`.
- Every write checks free text with `guardWrite`, changes the row and appends a
  history entry, in one transaction.
- New tables come from a new entry at the end of `MIGRATIONS` in `server/db.ts`.
  Never edit a migration that has already run.
- The server listens on 127.0.0.1 only. `tailscale serve` is the only thing that
  should reach it.
