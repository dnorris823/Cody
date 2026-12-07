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

4. Open `https://cody.<your-tailnet>.ts.net` on each phone and add it to the
   home screen.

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

Events are never stored. Cody asks Google each time, and keeps the answer in
memory for 30 seconds. An open Calendar page asks again every 30 seconds, and
again when you come back to it, so a change in Google shows within about a
minute. Google can push changes only to a public address, and Cody has none.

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

Chat needs `CODY_ANTHROPIC_API_KEY` in `.env`. `CODY_CHAT_MODEL` picks the
model and defaults to `claude-sonnet-5-5`.

The agent is the Claude Agent SDK, locked down in `server/agent/chat.ts`:

- No built-in tools, so no shell, no files and no web. Only Cody's tools in
  `server/agent/tools.ts`, which write through `repo.ts` like the app does.
- No settings files, and a subprocess environment with the API key and none
  of the server's other secrets.
- At most 10 turns and $0.25 per question, and a 2-minute timeout.
- Each question's cost goes into the `agent_runs` table.

Messages pass the never-store guard before they are saved or sent. The
conversation lives in the database, so it moves and backs up with everything
else. "New chat" starts over without deleting the old messages.

## Tell Cody your chores and areas

The "Tell Cody" button on both tabs of the Chores page opens a box that takes a
line or a paragraph. Cody splits it into new areas and chores. It picks an
owner for each area, and an area, a cadence and a person for each chore. A
chore can go in an area proposed in the same batch. You fix anything wrong,
then confirm. Nothing saves before that.

- The proposal run in `server/agent/tellCody.ts` uses the chat's lock-down. Its
  only tools are `list_areas` and `list_chores`, so it can't write. It gets 2
  turns and $0.10.
- Cody flags anything that looks like an existing chore or area and doesn't add
  it. The server also matches titles and names itself, so a duplicate the
  model misses is still caught.
- Confirmed areas save first through `repo.createArea`, then chores through
  `repo.createChore`, all as Cody working for you, in one transaction. One name
  the never-store guard refuses saves none of them.
- The box needs the same `CODY_ANTHROPIC_API_KEY` as chat, and says so when
  it's missing.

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

## Add a page

1. Write a component in `src/pages/`. Wrap it in `<Page title="...">`.
2. Add one entry to `src/pages/registry.tsx`.

The router, the desktop sidebar, the phone bottom bar and the More page all read
the registry. Keep `nav: "primary"` to four pages, because the phone bar holds
four plus More.

## Add an action that runs Cody

Every button that runs the agent costs money, so it uses `CodyButton` from
`src/components/ui.tsx`. It takes the same props as a plain button, plus
`label`, the words for what it does. It shows Cody's spark and a violet tint,
and its name and tooltip end in "(uses Cody)". The `--cody` tokens in
`src/styles.css` hold the tint for both themes.

- Mark the button that starts the run, not the button that opens the sheet.
- Keep free actions next to it, such as a confirm step or "New chat", as plain
  buttons.
- Show `<CodyLegend />` once where people first meet the button.
- Add the component and its route to `AGENT_CALLS` in
  `tests/codyButton.test.ts`.

The buttons that run Cody now are chat's send, Tell Cody's "Sort it out", and
"Ask Cody" in the step editor.

## Add a setting

Add one entry to `SETTINGS` in `shared/settings.ts`. The settings page, the
family default and each person's override all come from that list.

## Rules for the server

- Every write goes through `server/repo.ts`.
- Every write checks free text with `guardWrite`, changes the row and appends a
  history entry, in one transaction.
- New tables come from a new entry at the end of `MIGRATIONS` in `server/db.ts`.
  Never edit a migration that has already run.
- The server listens on 127.0.0.1 only. `tailscale serve` is the only thing that
  should reach it.
