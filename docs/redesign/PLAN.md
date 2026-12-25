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
| 4 | Not tonight, slipping, and turns | The three rules below, the Sunday question on the reset page, and undo | Done |
| 5 | Today, the top half | Tonight, "The rest can wait", done chores that stay, and one line each for a handoff and for what Cody made. It is at `/today`, and no menu has it yet | Done |
| 6 | Today, the line and the days ahead | Seven days, the month, and each theme's own line. **Then Dominic tries it on this PC, with invented data** | Done. Dominic saw it on December 24 |
| 7 | Today on a computer | Each day under its part of the line, and a chore can be dragged to another day | Done |
| 8 | One Add box, and List with views | Mine, low energy, waiting, asking on Sunday, new from Cody, and your own. It also settles where points and perks show for a person who turned them on | Done |
| 9 | House, and the switch | The bar becomes Today, List, House and Cody. Settings gets groups. Cody's chat and briefs read tonight's list. The guide says how slips and turns work. **Dominic sees it before it merges** | Merged on December 24. Dominic saw it the same day |
| 10 | Pause the house | From House or from a trip. You pick the days, whose chores stop, and what carries on | Done |
| 11 | Notifications, the guide, and the numbers | Events first in notifications, new guide pictures, and the mock's measurements taken on the real app | Done |

Dominic sees the finished layout at step 9 with the same measurements as the mock, taken on
the real app. Updating the live copy is not part of this plan.

## The rules

**Tonight.** Cody fills your time with your minimum chores, then any other tag that goes
first, then what has a date, then what something else waits on, then what has waited longest. There is always at least one. The list
is set once an evening, so ticking one off never brings another. Two people who look at the
same evening see the same chores, in every theme.

**A slip.** An evening counts as a slip when Cody picked the chore for it and the chore was
still not done at the end. "Not tonight" is a slip too, and the chore comes back the next
day, or on its next set weekday. These don't count:

- a chore under "The rest can wait", because Cody left it out
- an evening when the house was paused
- a chore that was handed to someone, or was waiting on another one. An evening when they
  still had to answer counts as handed
- a chore the person put on the list themselves

After three slips in a row the chore leaves the nightly list, and Cody asks its owner about
it once on Sunday. Daily chores, minimum chores and anything with a due date never leave.

**A chore that never fits.** One that has been due for two weeks and was never picked gets a
question on Sunday as well. Otherwise a long chore could wait forever and nobody would hear.
It stays under "The rest can wait". The two weeks start with the first evening list, so
nobody gets a page of questions on the first Sunday.

**The answers.** Keep it, do it half as often, ask someone else, or drop it. A task gets a
day instead of coming round less often. After an answer the count starts again.

**Turns.** One owner stays the default. A chore can take turns, or go to whoever gets to it.
A turn goes to whoever did the chore longest ago. So doing it for someone never costs you
your turn, and whoever has the chore when turns begin goes first. A chore for whoever gets
to it is on both evenings, on nobody's list, until one of them takes it.

**No split.** Nothing compares the two people: no percentages, bars or totals. "Done this
week" and "The split" go no later than step 9, in every theme. Cody's chat and briefs don't
compare them either. The Sunday reset stops counting each person's wins and only names some.
Your minutes show only to you.

**The days ahead** show only events until you tap a day.

**A pause.** The chores you don't tick stand still from the first day to the last. They are on
no evening and in no reminder, and none of it counts as waiting or as a slip. A chore that
would have come round while you were away comes back as many days after you as it fell after
you left, within a week. One that was already waiting comes back on the first day. A chore
with a set weekday comes back on that day. A task with a due day never stops. There is one
pause at a time.

**Points and perks**, for a person who turned them on. Points show beside the minutes on
their own evening, on the list, and on a chore's card. The balance and the perks are on the
House page. Nothing puts two people's points side by side.

## Other themes

Black Mesa v2 and Jet Age v2 keep the first pages they draw themselves, and use the app's
List and House in their own colors. They follow every rule above. Jet Age v2's Family page
loses its comparison.

Jet Age and Black Mesa use the new Today, with a plain line in their colors.

## Data

A step that changes the database only adds to it. After each one, the tag `before-redesign`
must still run on the same data.
