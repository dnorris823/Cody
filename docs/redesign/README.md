# Cody's new first page

Dominic said yes to this layout on December 23, 2026. [PLAN.md](PLAN.md) says how it gets
built, step by step. The three themes in it, Rainier, Orcas Island and Bainbridge, are in
the app already. The tag `before-redesign` marks the version before any of this.

Open [mocks.html](mocks.html) in a browser. It is one file and loads nothing. The arrows
at the top go through 15 screens, and everything on them works. The button on the right
has light and dark, the time of day, Sam's view, and phone or computer. Everyone and
everything in it is invented.

It follows [what other apps can teach Cody](research.md). The three layouts before it are
in [older/](older/README.md).

## What a person sees first

- **Top half: tonight.** The events, then the chores that fit the time you have. Below
  them, "The rest can wait".
- **The line.** Seven days with your minutes on each. It stays in reach. On a long evening
  it docks above the bar, and when you scroll it stays at the top.
- **Bottom half: what's coming.** One row for each day, with its events. A tap opens the
  day, and each person's chores start their own group.

The themes give the line a meaning. In Rainier it is a ridge, in Orcas Island the
waterline, and in Bainbridge a ferry route. A higher ridge, deeper water or a longer
queue of cars is a fuller day.

On a computer each day hangs under its part of the line, with all the names. You can drag
a chore to another day or onto tonight. Both evenings, the plans and the week fit on one
1280 by 800 screen, except the last line of Friday, the fullest day.

## What I tried

I drew four grey sketches on the same household and measured them before drawing anything
nice. They are in [sketches/](sketches/sketches.html).

| Sketch | Rows on the first screen | Names in a sentence | Whole days ahead | The same on a busy evening |
|---|---|---|---|---|
| Strip on top, days below (closest to Days) | 10 | 8 | 1 | 0 days |
| **Now over next** | **15** | **3** | **4** | **2 days, and the line still shows** |
| Two pages, now and next | 11 | 0 | 0 | 0 days |
| One chore at a time | 9 | 6 | 3 | 3 days |

"Now over next" won. It has the same parts as Days, because reading by day is what the
best apps do. Three things differ. Tonight is cut to the time you have. The line sits
between now and next, so a busy evening can't push the week out of reach. The days ahead
show only events, because Cody brings each chore on its own evening.

## The numbers

The same household ran in all three: two adults, a baby, 12 areas, 35 chores and tasks,
22 more in two plans, and a normal week of events. The phone is 390 by 844. "Down" is how
far you scroll to see all of the answer, in screens. A row has a line or a spot of its own.

| | The app before | The first Days | This mock | The app now |
|---|---|---|---|---|
| Chores in rows on the first screen | 1 | 7 | 5 | 7 |
| Chores inside a sentence | 0 | 17 | 2 | 3 |
| Events with their own spot | 1 | 0 | 10 | 8 |
| Events inside a sentence | 0 | 8 | 0 | 0 |
| Whole days ahead on the first screen | 0 | 3 | 4 | 3 |
| Length of the first page | 5.9 screens | 1.8 | 1.7 | 1.8 |
| Rows on the full list's first screen | 3 | 13 | 13 | 12 |
| Chores and events in rows on a computer | 4 | 49 | 43 | 36 |
| What do I do now? | 0 taps, 3.1 down | 0 | 0 | 0 |
| What events are on Thursday? | 1 tap, 2.1 down | 0 | 0 | 0 |
| Everything on Thursday, chores too | 1 tap, 2.5 down | 0 | 1 tap | 1 tap |
| What does Sam have tonight? | 1 tap, 0.2 down | 0 | 0 | 0 |
| What is waiting? | No screen says it | 2 taps | 2 taps | 2 taps |
| What is left for the trip? | 3 taps, 0.7 down | 2 taps | 0.7 down, 1 tap | 0.4 down, 1 tap, 0.5 down |

**What got worse.** The first Days named 24 chores on its first screen. This names 7. A
later day's chores take a tap, or one switch that shows them on every day and stays on.
Everything due by tonight also takes a tap, because two chores are under "The rest can
wait".

**The app and the mock.** I took the same measurements on the app itself on December 24,
once step 9 was in. The answers take the same taps. The first screen names 10 chores where
the mock names 7, and shows 3 whole days ahead where the mock shows 4. On a computer it shows
36 rows where the mock shows 43. A plan opens on a page of its own, so its list starts lower.

## How each idea works

| Idea | In the mock |
|---|---|
| Fit tonight to your time | Tap "30 min". Cody fills it with your minimum list, then what has a date, then what somebody waits on, then what waited longest. It says why for each. There is always at least one. The list is set once, so ticking one off never brings another |
| The other evenings | Each person sets their own usual minutes for each weekday |
| Not tonight | On the chore. It comes back the next day, or on its next set weekday |
| A chore that slips three times | It leaves the nightly list, and Cody asks its owner once on Sunday. List has a view, "Asking on Sunday". Minimum chores and anything with a due date never leave |
| Turns | "Take turns" and "Whoever gets to it" are beside the two names on a chore. The row says "Your turn" |
| Waiting | A view with no number. Your own rows say "Since Monday". Sam's say nothing |
| One Add box | It marks the words it understood, and a tap turns one back into plain words. It stays open for the next one. Several lines go to Cody |
| The month | The button at the end of the line. The chosen day opens under it |
| Without opening it | Notifications for Android and iPhone, events first |
| Views | Each person has their own. A dot shows a changed view, and you can save it for yourself or for both |
| Pausing the house | From House or from the trip. You tick what carries on |
| No split | No percentages, bars or totals that compare the two of you. "Done this week" is gone. Your minutes show only to you, on the computer too |
| Asking for a hand | A chore Sam asks you to take shows once, as the question. It isn't also in Sam's line |

A plan's task joins the evening list on its due day. "Now" means due by tonight.

## Where everything else goes

| Today | Here |
|---|---|
| Summary | Today |
| Family's Tonight and the week calendar | Today, in both halves |
| Chores, and Low battery | List, with a view for low energy |
| Me | The "Mine" view |
| Add a chore, Add a task, Tell Cody | One Add button |
| Chat, briefs, the Sunday reset | Cody, always at the right end of the bar |
| Checking what Cody made | One line on Today, and the view "New from Cody" |
| Up for grabs | "Nobody has these yet", under the week |
| Areas, plans, history, notes, templates, perks, settings | House |
| Handoffs | A line on Today. "Ask Sam" and "Do it for Sam" are on the chore |
| A running chore | A strip above the bar |
| Getting started | The first day's page |

## The themes

Rainier, Orcas Island and Bainbridge. Their plan is in
[docs/themes/pnw/PLAN.md](../themes/pnw/PLAN.md). The last screen of the mock shows an
earlier version of them on the Summary people use now. The app has the finished ones.

## What Dominic decided

1. This is the layout to build.
2. The names come from Washington State.
3. The days ahead show only events until you tap.
4. Rainier is the default theme.

## Not in the mock

Voice, notes, history, templates, perks and settings are named and not drawn. Cody's
answers are written in advance. The mock's rule for a slip is simpler than the one in
[PLAN.md](PLAN.md).

## Building and measuring

```sh
# in app/, at the version on main
npm install && npm run build

# in docs/redesign/
node measure/seed.mjs ../../app house.db         # today's app, same household
PRETEND_NOW=2027-04-13T17:40:00-07:00 node measure/serve.mjs ../../app house.db 8941
node build.mjs                                   # writes mocks.html
node measure/check-model.mjs 8941                # the mock and the app agree
node measure/contrast.mjs                        # the flat colors
node measure/paper.mjs <playwright-core/index.mjs>          # words on the printed paper
node measure/measure.mjs 8941 <playwright-core/index.mjs>   # writes measure/results.json
node measure/measure.mjs 8941 <playwright-core/index.mjs> built   # only the app now
node sketches/sketches.mjs <playwright-core/index.mjs>
```

Playwright isn't a dependency of this repo, so install `playwright-core` somewhere else.
It uses the Chrome on your computer. Don't commit `house.db`.

| File | What it holds |
|---|---|
| `src/household.js`, `src/model.js` | The invented household, the app's due rules, and what fits tonight |
| `src/themes.js` | Every color of the three themes, light and dark, and the sky by the hour |
| `src/pages.js`, `src/ui.js`, `src/cody.js`, `src/app.js` | The mock itself |
| `src/scene.css`, `src/mock.css` | How the scenes move, and everything else |
| `scenes/` | The mock's scenes and the line of days. The app has its own version of the scenes in `app/src/themes/pnw/`, and the art is there |
| `summary/` | The Summary of December 23, captured from the real app |
