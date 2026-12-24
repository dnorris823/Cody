# Building the new layout

[README.md](README.md) describes the layout Dominic approved, and [mocks.html](mocks.html)
is the mock. This file says how it gets built and which rules it follows.

Each step is one small pull request, and `main` works after every one. The pages people use
now look and work the same until step 9.

## Steps

| | Step | What it brings | Status |
|---|---|---|---|
| 1 | The plan and the mock | This folder | Done |
| 2 | The week from the server | `GET /week` gives seven days, with each person's chores and your own minutes. Events stay on `GET /calendar`, because Google can be slow or down and tonight's chores must not wait for it | Done |
| 3 | Fit tonight to your time | `GET /tonight` gives the list and the reason for each chore on it. Usual minutes for each weekday, and another number for one evening | Done |
| 4 | Not tonight, slipping, and turns | The three rules below, the Sunday question, and undo | |
| 5 | Today, the top half | Tonight, "The rest can wait", done chores that stay, and one line each for a handoff and for what Cody made | |
| 6 | Today, the line and the days ahead | Seven days, the month, and each theme's own line. **Then Dominic tries it on this PC, with invented data** | |
| 7 | Today on a computer | Each day under its part of the line, and a chore can be dragged to another day | |
| 8 | One Add box, and List with views | Mine, low energy, waiting, asking on Sunday, new from Cody, and your own. It also settles where points and perks show for a person who turned them on | |
| 9 | House, and the switch | The bar becomes Today, List, House and Cody. Settings gets groups. **Dominic sees it before it merges** | |
| 10 | Pause the house | | |
| 11 | Notifications, the guide, and the numbers | Events first in notifications, new guide pictures, and the mock's measurements taken on the real app | |

Dominic sees the finished layout at step 9 with the same measurements as the mock, taken on
the real app. Updating the live copy is not part of this plan.

## The rules

**Tonight.** Cody fills your time with your minimum chores, then any other tag that goes
first, then what has a date, then what something else waits on, then what has waited longest. There is always at least one. The list
is set once an evening, so ticking one off never brings another. Two people who look at the
same evening see the same chores, in every theme.

**A slip.** An evening counts as a slip when Cody picked the chore for it and the chore was
still not done at the end. "Not tonight" is a slip too. These don't count:

- a chore under "The rest can wait", because Cody left it out
- an evening when the house was paused
- a chore that was handed to someone, or was waiting on another one

After three slips in a row the chore leaves the nightly list, and Cody asks its owner about
it once on Sunday. Daily chores, minimum chores and anything with a due date never leave.

**A chore that never fits.** One that has been due for two weeks and was never picked gets a
question on Sunday as well. Otherwise a long chore could wait forever and nobody would hear.

**Turns.** One owner stays the default. A chore can take turns, or go to whoever gets to it.

**No split.** Nothing compares the two people: no percentages, bars or totals. "Done this
week" and "The split" go no later than step 9, in every theme. Cody's chat and briefs don't
compare them either. Your minutes show only to you.

**The days ahead** show only events until you tap a day.

## Other themes

Black Mesa v2 and Jet Age v2 keep the first pages they draw themselves, and use the app's
List and House in their own colors. They follow every rule above. Jet Age v2's Family page
loses its comparison.

Jet Age and Black Mesa use the new Today, with a plain line in their colors.

## Data

A step that changes the database only adds to it. After each one, the tag `before-redesign`
must still run on the same data.
