# How to use Cody

Cody keeps track of the house for us. It holds our chores, reads the family
calendar, and keeps notes about what each of us likes. You can ask it things,
and it reminds you in the evening about what is left.

This guide walks through all of it. Read the first section to get Cody onto
your phone. After that, read whatever you need, in any order.

Cody also reads this guide. If you can't find something here, tap the round
Cody button in the app and ask, such as "How do I hand a chore to Sam?".

The people in the examples, Alex and Sam, are made up. So are their chores.

## Set up your iPhone

You do this once. It takes about ten minutes.

Cody is private. It isn't on the open internet, so Safari can't reach it until
your phone joins our private network. That network is called Tailscale. These
steps get your phone onto it, then put Cody on your Home Screen.

### 1. Accept the Tailscale invite

You get an invite by email or text from whoever runs Cody.

1. Open the invite link on your iPhone.
2. Sign in with the account the invite asks for.
3. Accept the invite.

### 2. Install the Tailscale app

1. Install Tailscale from the App Store.
2. Open it and sign in with the same account as the invite.
3. When iPhone asks to add a VPN configuration, tap Allow. Tailscale uses a VPN
   to connect your phone to Cody. It does not send your other browsing through
   Cody.

### 3. Turn on VPN On Demand

This keeps Tailscale connected, so Cody opens without you thinking about it.

1. In the Tailscale app, open its settings.
2. Find VPN On Demand and turn it on.

If you skip this, open the Tailscale app and connect it whenever Cody won't
load.

### 4. Open Cody in Safari

Open Safari and go to the Cody address. It looks like
`https://cody.<your-tailnet>.ts.net`. Whoever runs Cody sends you the exact
address.

Use Safari for this step. Another browser can open Cody, but only Safari can
add it to the Home Screen in a way that gets notifications.

If the page doesn't load, check that Tailscale says Connected, then try again.

### 5. Add Cody to your Home Screen

1. In Safari, tap the Share button. It is the square with an arrow pointing up.
2. Scroll down and tap Add to Home Screen.
3. Tap Add.

### 6. Open Cody from the new icon

Close Safari. From now on, open Cody from its icon on your Home Screen. It opens
full screen, like any other app.

This matters for notifications. iPhone only delivers notifications to Cody when
you open it from the Home Screen icon, not from a Safari tab.

### 7. Finish the Getting started card

The Summary page opens with a card called Getting started. It ticks off each
step as you do it.

![The Getting started card on the Summary page](images/summary-getting-started.webp)

- **Add Cody to your Home Screen.** This ticks itself once you open Cody from
  the icon.
- **Turn on notifications.** Tap Turn on, then tap Allow when iPhone asks.
- **Answer Cody's questions.** About two minutes. See
  [Cody's questions](#codys-questions).

The card goes away once all three are done. Tap Hide to put it away sooner.

### On Android

Install Tailscale from the Play Store and sign in, the same as above. Open the
Cody address in Chrome. Tap the menu, then Add to Home screen, then open Cody
from the new icon.

## Finding your way around

On a phone, a bar along the bottom holds the four main pages:

| Tab      | What it's for                                          |
| -------- | ------------------------------------------------------ |
| Summary  | Your chores tonight, and what the family did this week |
| Chores   | Every chore, task and area of the house, and our plans |
| Calendar | The family calendars Cody can see                      |
| Family   | Who has what tonight, and handing chores to each other |
| More     | Everything else, such as Tell Cody, Notes and Settings |

More holds [Tell Cody](#tell-cody), [Check what Cody made](#check-what-cody-made),
[Sunday reset](#sunday-reset), Notes, History, Me and Settings. It also has Perks, once
you turn on [points and perks](#points-and-perks). On a computer, all the pages sit in a
column on the left.

The round button in the bottom corner opens a chat with Cody. It is on every
page. See [Ask Cody](#ask-cody).

### The spark

Some buttons show a small four-pointed spark. A spark means the button asks
Cody, the AI, to do some work. Each tap costs a few cents. Buttons without the
spark are free. The spark shows on the chat's Send button, on Done talking in
[Tell Cody](#tell-cody) and the [Sunday reset](#sunday-reset), on Ask Cody when you
break a chore into steps, on Make a plan when Cody spots an event, and on Suggest
when you ask Cody for perks.

### When Cody can't be reached

If your phone can't reach Cody, a bar says "Cody isn't reachable. Changes won't
save until it's back." Check that Tailscale is connected. If it is, Cody itself
may be down, so tell whoever runs it.

## Summary

The Summary page is the first page you see. It greets you and shows your
evening.

![Your chores tonight on the Summary page](images/summary-tonight.webp)

From the top:

- **Plan the week.** Opens the [Sunday reset](#sunday-reset). It's there every day.
- **Getting started.** Only until you finish setting up.
- **From Cody.** Only when Cody made things that nobody has checked. See
  [Check what Cody made](#check-what-cody-made).
- **Can you take these?** Only when someone asked you to take a chore for them.
  See [Ask for a hand](#ask-for-a-hand).
- **Today** and **This week.** Your briefs from Cody. See [Briefs](#your-briefs).
- **Tidying now.** Only when someone else is doing a chore right now. Tap Join
  to do one alongside them.
- **Yours tonight.** Your chores that are due, and your [tasks](#tasks) that
  are ready to do. The tag at the top, such as
  "Minimum 1 of 2", counts your
  [minimum evening](#the-minimum-evening) chores. When the list is empty, it
  says "Nothing on your list. Enjoy the couch."
- **Just one.** Under your list. It shows one chore at a time, so you don't
  have to choose. See [Just one](#just-one).
- **Up for grabs.** Only when a task has nobody to do it. Tap "I'll take it" to
  make it yours. See [Up for grabs](#up-for-grabs).
- **Coming up.** Only when Cody spotted something on the calendar that could use
  a plan. See [When Cody spots an event](#when-cody-spots-an-event).
- **A card for each plan.** What is ready to do for a trip, a birthday or
  something else that is coming up. Once it is over, the card asks what to do with
  the tasks that are left. See [Plans](#plans).
- **Done this week.** How many chores each person did since Monday.
- **15-minute tidy.** Start a shared timer. See
  [The 15-minute tidy](#the-15-minute-tidy).
- **Around the house.** How fresh each area is. See [Areas](#areas).
- **Recently.** The last few changes anyone made. "All history" opens the
  [History](#history-and-undo) page.

### Your briefs

Cody writes you a short message about your day and another about your week.

- **Morning brief.** Today's events, your chores that are due, and your tasks
  that are due soon. It comes at 7:00 a.m.
- **Weekly brief.** The next 7 days, what got done and what is waiting. It comes
  on Sunday at 6:00 p.m.

When Cody starts to offer a [plan](#when-cody-spots-an-event), your next morning
brief ends with one sentence about it.

Each one shows on the Summary page and sends a notification with its first
sentence. If the computer Cody runs on was off and the morning brief is more
than 3 hours late, Cody skips it.

You choose how each brief works in Settings, under Briefs. "Only when I ask"
puts a "Write it now" button on the Summary page instead. You can ask for up to
5 a day. "Off" hides the card.

## Chores

The Chores page has three tabs, Chores, Areas and [Plans](#plans).

![The Chores page](images/chores.webp)

### Chores and tasks

Cody uses two words for the things to do:

- **A chore** repeats, such as "Wipe the counters" every day.
- **A task** is done once, such as "Book the pet sitter". Once someone does it,
  it's finished.

Both sit in the same list. Both can have an area, a person, steps, tags and
points. In this guide, what it says about a chore is true of a task too, unless
it says otherwise. See [Tasks](#tasks).

### A chore in the list

Each row shows:

- **The box on the left.** Tap it to mark the chore done.
- **The name.** Tap it to open the chore's own page.
- **Start with.** The chore's first step, if it has one.
- **Small labels.** The area, who does it, how often, how long it takes, its
  [tags](#tags), and what it pays if you turned on
  [points](#points-and-perks). A chore that isn't running now shows when it starts, such as "Starts April 1", or "Ended". A task says "Task" and the day it's due,
  such as "Due Friday". One that can't start yet says what it
  waits for, such as "Waiting for Run the washer". See
  [When one thing waits for another](#when-one-thing-waits-for-another). "New from Cody"
  shows until someone [checks it](#check-what-cody-made).
- **Start.** Tap it when you begin. See
  [Start, and doing chores together](#start-and-doing-chores-together).
- **When it was last done**, and by whom.

Once someone does a chore, its box shows a filled tick and its name turns lighter,
until it is due again. A task keeps an empty box until someone does it. So does a
chore that waits for another, or that isn't running now.

### Mark a chore done

Tap the box. The box fills with a tick. Now and then a small surprise appears too:
confetti, a joke or a cheer. If you turned on [points](#points-and-perks), a notice
shows what you earned.

Done by mistake? Open [History](#history-and-undo) and tap Undo on that line.

If your first chore comes after 3 or more days with none, Cody says "Welcome
back". It never mentions the gap.

### Filter and sort

Tap Filter and sort to choose:

- **Type.** All, Chores or Tasks.
- **Who.** Everyone, Mine, one person, or Nobody.
- **Area.** One area, or chores with no area.
- **Tag.** One [tag](#tags), or chores with no tag.
- **Plan.** The list leaves out a [plan's](#plans) tasks unless you ask. Pick one
  plan, or "With every plan" to see everything together.
- **Made by.** Anyone, Cody, or "Cody, not checked yet".
- **Show.** All, Due now, or Done for now. A chore that isn't running now, or
  that waits for another, shows only under All. A finished task shows only under Done for now.
- **Sort.** Due first, Quickest first, By area, or A to Z. Most points is there too, if
  you turned on [points](#points-and-perks).

The button shows a number when a filter is on, so you can tell the list is
narrowed. Your choices stay on this phone.

### Low battery

Tap Low battery on a tired evening. The list then shows only low-energy chores.
It turns itself off at midnight.

### Add a chore

Tap Add a chore and fill in:

- **What.** The chore's name, such as "Wipe the counters".
- **First step**, optional. A move small enough to start on a hard day, such as
  "Open the dishwasher".
- **Area.** Which part of the house it belongs to.
- **How often.** See the table below. For something you do once, use
  [Add a task](#tasks) instead.
- **Who.** Leave it on "Area owner" to give it to whoever owns the area. Pick a
  person to pin it to them.
- **When.** Always, between two dates, or part of the year. See
  [When a chore runs](#when-a-chore-runs).
- **Energy.** Low, medium or high.
- **Tags**, optional. Tap any that fit. New tag makes one on the spot. See
  [Tags](#tags).
- **Flexible.** Fine a little late. See below.

### Tasks

A task is something to do once. Tap Add a task and fill in what, who and the
rest, the same as for a chore. Two dates are only for tasks. Both are optional.

![The Add a task form](images/add-task.webp)

- **Show from.** The day the task first shows up for you. Before that it stays
  off your Summary page, the evening nudge and Just one. The Chores list still
  has it, with the tag "Shows from May 1".
- **Due by.** The last day it's on time. The task is late only after this day.

So you can write down everything for a trip months early, and each task shows
up when it's time.

| Dates you set  | When it shows          | When it's late               |
| -------------- | ---------------------- | ---------------------------- |
| Both           | From its Show from day | After its Due by day         |
| Only Due by    | Right away             | After its Due by day         |
| Only Show from | From that day          | The day after it first shows |
| Neither        | Right away             | The day after you add it     |

Once a task shows, it stays on the Summary page until someone does it. The
evening nudge names it from 3 days before it's due. Change that number in
[Settings](#notifications) under "Days of warning for a task". A task with no
Due by day is in the nudge as soon as it shows. The Calendar page shows a task
on the day it's due.

A finished task leaves the list. To find it again, tap Filter and sort and set
Show to Done for now. To get it back, undo it on the
[History](#history-and-undo) page.

A task can turn into a chore, and a chore into a task. Change How often on its
own page.

### Up for grabs

A task can belong to nobody. That happens when you pick no person for it and it
has no area, or its area has no owner. Cody shows it to everyone, so it doesn't
get missed.

![The Up for grabs card on the Summary page](images/up-for-grabs.webp)

Once the task is ready to do, it shows on everyone's Summary page under Up for
grabs. Tap "I'll take it" and it moves to your own list. It leaves everyone
else's page.

- **If two of you tap it**, the first one gets it. The other sees who has it, such
  as "Sam already has "Book the pet sitter"."
- **If you change your mind**, undo it on the [History](#history-and-undo) page.
  The task is up for grabs again.
- **If you just want it done**, tap its box. You don't have to take it first, and
  the points are yours.

The evening nudge goes to everyone and says nobody has the task yet. It starts 3
days before the task is due, the same as for your own [tasks](#tasks). On
Android, a nudge about only that task has an "I'll take it" button.

This is for tasks only. A chore that repeats and has no owner doesn't show
under Up for grabs. A task in a [plan](#plans) shows on that plan's card instead,
with the same button.

### How often a chore repeats

| Choice                                 | When it is due again                  |
| -------------------------------------- | ------------------------------------- |
| Daily                                  | The day after it was last done        |
| Every 2 to 6 days                      | That many days after it was last done |
| Weekly                                 | 7 days after it was last done         |
| Every Monday, Every Tuesday, and so on | On that day each week                 |
| Every 8 to 29 days                     | That many days after it was last done |
| Monthly                                | 30 days after it was last done        |

A chore on a set day, such as "Every Tuesday", stays due until someone does it.
If you do it early, on Monday, it is still due again next Tuesday. A new chore
on a set day waits for its first day.

### When a chore runs

A chore can stop for part of the year, like mowing the lawn. Set When
as you add the chore, or tap it on the chore's own page.

| Choice           | What you set                                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Always           | Nothing. The chore repeats all year. Every chore starts this way                                                       |
| Between dates    | A first day, a last day, or both, such as June 1 to June 30, 2027. Leave one blank for no limit. It does not come back |
| Part of the year | A first day and a last day, such as April 1 to October 31. It comes back every year                                    |

Both days count. Part of the year can cross the new year, such as November 15
to March 1.

Outside its days, the chore is never due and never late. It stays in the Chores
list with a tag, "Starts April 1" or "Ended". It leaves the evening nudge, the
Calendar page, the area's fresh bar and the split on the Family page.

When its days start again, the chore is due on the first one. A chore on a set
day waits for that day, such as the first Tuesday in April. The time it was
stopped never counts as waiting, so nobody earns rescue points for it.

### Flexible chores

Some chores don't need doing on the dot, like watering plants. Make them
flexible. A flexible chore shows Fresh, Soon or Due, and never shows as late.
Its tag reads "or so", as in "Every 3 days or so".

### Tell Cody

Say everything on your mind about the house, in any order, for as long as you like.
Cody turns it into areas, chores, tasks, [plans](#plans) and [notes](#notes). One line
works too. Tap Tell Cody on the Chores or Areas tab, or find it under More.

![Telling Cody about the house](images/tell-cody.webp)

1. Tap the big microphone and talk, or type in the box. Pause as often as you like.
   The microphone works as it does in the [Sunday reset](#talk).
2. Tap Done talking. A long talk takes Cody about a minute.
3. Cody may ask up to 5 questions, once. Skip any of them. Cody makes its best guess at
   the rest.
4. Look at what Cody found, counted by area. Tap an area to see what is in it.
5. Tap Save it all. Nothing is saved before that.

![What Cody found, by area](images/tell-found.webp)

- **What Cody has already** is under "In Cody already". Cody makes no second copy. If
  you said something different this time, such as another day, it says so and changes
  nothing. Tap the name to change it yourself.
- **What Cody couldn't use** is in its own list, so nothing gets lost quietly.
- **Dates work.** "Mow every week from April to October" runs for that part of every
  year. "Return the library books by Friday" is a task due on Friday.
- **Twice a year** is longer than Cody's longest schedule, which is every 30 days. Cody
  makes a task for the next time and says so.
- **New chores start on different days**, so they don't all land on one evening.

Changed your mind? Tap Undo all of it right after you save, or undo it later in
[History](#history-and-undo). Undo leaves alone what someone has checked, changed or
done since.

What you say stays on your phone until you save, for a day at most. Then it's deleted.
Cody reads it, but never saves it. If it holds something that looks like a password or a
card number, Cody shows you the words and won't read any of it until you take them out.

### Check what Cody made

Cody guesses. This page lists what it made that nobody has looked at, by area. Open it
from the From Cody card on the Summary page, or under More.

![Checking what Cody made](images/check.webp)

- **Keep** says it's right as it is. "Keep all" does a whole area at once.
- **Edit** changes the name, the person, the schedule or the area. Saving counts as
  checked.
- **Remove** takes it away. Removing an area leaves its chores, with no area.
- A small line says what Cody guessed, such as "Cody guessed how often."

Every tap saves, and Undo is at the top. Do five now and the rest next week. Either of
you can carry on where the other stopped.

Chores from Tell Cody work right away, but they send no notifications until someone
checks them. Something you asked for in chat does.

### Made with Cody

Cody marks everything it makes, in Tell Cody, in a chat, in a Sunday reset or in a plan
it drafted. In a list, a small "New from Cody" tag shows until someone checks it. What
you approved in a reset or a plan counts as checked, because you saw each one before
you saved it.

On its own page, a line says when Cody made it, where, and who checked it. That line
stays. To see all of them, pick Cody next to "Made by" in
[Filter and sort](#filter-and-sort).

### A chore's own page

Tap a chore's name to open its page.

![A chore's details](images/chore-details.webp)

At the top are Done and Start, the same as in the list. Below that:

- **Steps.** A short checklist. See [Steps](#steps).
- **Waits for** and **Holds up.** What has to finish before this can start, and
  what can't start until this is done. See
  [When one thing waits for another](#when-one-thing-waits-for-another).
- **Details.** Every setting for the chore. Change any of them here. Text
  fields show Save once you change them.
- **Recent changes.** What happened to this chore lately.
- **Remove this chore.** At the bottom. You can undo a removal from History.

The details are:

| Setting     | What it does                                                                          |
| ----------- | ------------------------------------------------------------------------------------- |
| Name        | What the chore is called                                                              |
| First step  | Shows as "Start with" on the chore and in the evening nudge                           |
| Who does it | A person, or "The area's owner"                                                       |
| Area        | Which part of the house                                                               |
| How often   | See [How often a chore repeats](#how-often-a-chore-repeats). Flexible sits next to it |
| When        | See [When a chore runs](#when-a-chore-runs). For a task, see [Tasks](#tasks)          |
| Plan        | Only on a task. Put it in a [plan](#plans), move it to another, or take it out        |
| Energy      | Low, medium or high. Low battery shows only the low ones                              |
| Tags        | Tap a tag to put it on or take it off. New tag makes one. See [Tags](#tags)           |
| How long    | Your guess in minutes, until Cody learns the real time                                |

Cody learns how long a chore takes. After 3 times someone taps Start and then
finishes, it uses the middle of the last 5 real times. Your guess then goes
away.

### Steps

A big chore is easier as a few small steps.

- **Break it down.** Pick how much detail you want, then tap Ask Cody. Cody
  suggests steps. Add a note if it helps, such as "I only have 10 minutes".
- **Edit, reorder or delete** any step, then tap Save steps. Nothing saves
  before that.
- You can also write the steps yourself without asking Cody.

Tick steps as you go. Ticking every step does not mark the chore done. Tap the
box for that. The ticks clear by themselves when the chore comes due again.

### When one thing waits for another

"Book the pet sitter" makes no sense before "Pick the dates". Say that one
waits for the other, and it stays out of your way until it's time.

![A task that waits for another one](images/waits.webp)

Every chore's and task's own page has two lists:

- **Waits for.** What has to finish before this can start. Tap Add what it waits
  for and pick from the list. Add as many as you need. The X takes one off.
- **Holds up.** What can't start until this is done.

Each line says who has it, and whether it's done or when it's due. Tap a name to
open its page.

While something waits, it stays off your Summary page, the evening nudge, your
morning brief, Just one, Up for grabs, and Tonight on the Family page. The Chores
list still shows it, with the tag "Waiting for" and the name. Once the last thing it waits for is done, it
comes back on its own dates. You can still mark it done early if you did it
anyway.

The days a repeating chore spent waiting don't count as late. So "Fold the laundry"
doesn't come back 5 days late because nobody ran the washer, and nobody earns rescue
points for those days.

What counts as done depends on what it waits for:

- **A task** has to be done once.
- **A chore that repeats** has to be done again each time. So "Fold the laundry"
  can wait for "Run the washer" every week.
- **A chore that is removed, ended or out of season** holds nothing up.

Two things can't wait for each other, even the long way round. Cody then says
which ones make the circle, and saves nothing.

### When a task is done late

Say you pick the dates 3 days after they were due. Every task that waits for it
then moves 3 days later, and so do the tasks that wait for those. Both dates
move, Show from and Due by.

- If several late tasks hold up the same one, only the longest delay counts.
- A task with no Due by day stays as it is. A chore that repeats never moves.
- A task in a [plan](#plans) never moves past the plan's last day. One that is due
  by the event never moves past the event's first day. If it has no room left, it
  says "Tight".

Undo on the [History](#history-and-undo) page puts the task and all the dates
back.

When you change a Due by day yourself, Cody asks whether to move the tasks waiting
for it too, and shows their new days. Pick Only this one to leave them. Close the
question and nothing changes.

### Tags

A tag is a label you put on chores, such as "Outside" or "Before guests come". A
chore can have several tags, or none. Each tag shows on the chore with its own
color.

Tap Tags on the Chores page to see every tag.

![The Tags sheet](images/tags.webp)

- **New tag.** Give it a name and a color.
- **Edit.** Rename a tag, change its color or its rules, or delete it. Deleting
  a tag takes it off its chores. The chores stay. Undo on the
  [History](#history-and-undo) page brings the tag back on all of them.

A tag can also have two rules. Both are optional:

- **Goes first.** Its chores come first in your lists and in the evening nudge,
  and count double when you roll the dice.
- **Extra points.** Shows only if you turned on [points](#points-and-perks). Each chore
  with the tag pays 1, 2 or 3 points more. All the tags on one chore add at most 3
  together. Changing a tag's points changes what its chores pay from then on. Points
  already earned stay.

Cody can put tags you already have on a chore it adds. Only a person can make a
new one.

### The minimum evening

Put the Minimum tag on the chores that matter most on a hard day. The Summary
page then counts them, as in "Minimum 1 of 2". Once they're done it says
"Minimum done. The rest can wait." The evening nudge leads with them too.

Minimum comes with Cody. It goes first, and adds 1 point for anyone who uses
[points](#points-and-perks). You can change its color, but not rename or delete it.

### Areas

An area is a part of the house, such as the kitchen or the bathroom. Each area
has an owner. Its chores go to the owner, unless a chore is pinned to someone
else.

On the Areas tab, each area shows:

- its owner, which you can change right there
- how many chores and tasks it has. Tap the count to see them on the Chores tab
- a bar showing how fresh it is

The fresh bar comes from the area's repeating chores. It fades from green to
grey as chores fall behind. It never turns red. A low bar describes the room,
not a person.

Tap an area's name to open its page. There you can rename it, say what it
covers, change its owner, see its chores and tasks, and add one straight into
it.

Tap Add an area to make a new one. Give it a name, a few words on what it
covers, and an owner.

## Plans

A plan is something that is coming up, and everything to do before it. A trip, a
birthday, a holiday, visitors or the start of school can all be a plan. Each job
in it is a [task](#tasks), and the plan counts them down for you.

### Make a plan

Cody can write the list for you. Nothing is saved until you have looked it over.

1. On the Chores page, tap the Plans tab, then New plan.
2. Say what's coming up, such as "We're going to the coast from June 12 to 19."
   Add anything that changes the list, such as who is coming or what is already
   booked.
3. Tap Write the list. It takes about 15 seconds, and you can close the box while
   you wait.
4. Look the list over and change what you like.
5. Tap Save the plan. Its page opens.

You can also ask in the [chat](#ask-cody), such as "My parents are staying on
January 22 to 24, help us get ready." Tap Look it over to open the same list.

If we have done something like it before, Cody starts from that list and says so
at the top, such as "I started from your Robin turns 6 plan and left out the bouncy
castle." It looks at our [templates](#templates) and at our past plans.

You can also pick a template yourself, under "Or start from a template". The list
opens at once, and it doesn't ask Cody or cost anything. Pick the day, change what
you like, and save.

If you'd rather start from nothing, tap Make an empty plan. Say what it is, pick
the day, and add the tasks yourself.

### When Cody spots an event

Early each morning, Cody looks at the calendar for trips, birthdays, holidays,
visitors and school events. When one gets close, it shows under Coming up on the
Summary page.

![An offer on the Summary page](images/plan-offer.webp)

- **Make a plan.** Cody writes a list for you to look over, as above. Nothing is
  saved until you tap Save the plan. If you close the list, the offer is still
  there.
- **Not this one.** The offer goes away for you. Someone else can still make the
  plan. If you tapped it by mistake, Undo on the [History](#history-and-undo) page
  brings it back.

You see two at most, the soonest first. After you say no to one, the next waits
until tomorrow. Cody leaves out an event that already has a plan.

Once one of us makes the plan, the offer is settled for everyone, and the plan's
card takes its place. If you remove that plan later, Cody doesn't offer it again.
A birthday comes back the next year.

Cody looks at each new event once. If you rename an event later, Cody doesn't look
again. Make the plan yourself then. Cody never sees a private or Busy event's
name, so it can't offer those.

You choose how this works in [Settings](#plan-offers): wait until you ask, offer, or
write the list ahead of time.

### Look over Cody's list

![A list Cody wrote for a trip](images/plan-draft.webp)

- **Leave a task out.** Untick it. Tick it again if you change your mind.
- **Change a task.** Tap its name to change the name, the day or the person. Tap
  More for what it waits for, its steps, how long it takes and its tags.
- **Add your own.** Tap Add a task under the list.
- **Change the event.** Tap Change next to its name. The tasks move with the day.
- **Suggest who does each.** Every task starts with nobody, so anyone can take
  it. Turn this on and Cody puts a name on each one, from how much each of us
  already has to do. Turn it off and the names go away.

If Cody doesn't know the day, the list asks "When is it?" at the top. Cody never
guesses a day. When the event is close, a task whose day has passed is due today
instead.

Closing the list doesn't lose it. Tap New plan again to go on, as long as you stay
on the Chores page. Start over throws the list away. If you don't want a plan
after all, one Undo on the [History](#history-and-undo) page removes it with every
task.

### Templates

![New plan, with a button for each template](images/new-plan.webp)

A template is a list of tasks to start a plan from. It keeps each task's name, how
long before or after the event it is due, its steps, its tags, how long it takes
and what it waits for. It doesn't keep dates or who does what.

Cody comes with six: Trip, Birthday, Holiday, Visitors, Start of school and End of
school. They are plain, so make them ours.

- **Save a plan as a template.** Open the plan and tap Save as a template at the
  bottom of its page. Give it a name, and New plan offers it from then on.
- **Improve a template.** When a plan came from a template, the same button lists
  what the plan would change in it, such as a new task or an earlier day. Untick
  what was only for this time, then tap Update. Or tap Save as a new template to
  leave the old one alone.
- **Change or remove one.** On the Plans tab, tap Templates, then Edit. You can
  change its name and its tasks, or remove it. Plans already made from it stay as
  they are.

A day that moved because [a task was done late](#when-a-task-is-done-late) doesn't
go into the template. When you update one, a day that was squeezed because the plan
started late stays out too.

### A plan's page

![A plan's page](images/plan.webp)

The page shows how many days are left, how many tasks are done, and every task
in the order it's due. A task that is past its day says Late. One that can't start
yet says what it's waiting for, and one with no days to spare says Tight. Tap a
task's name to open its own page, where you can add steps, tags, what it
[waits for](#when-one-thing-waits-for-another) and the rest.

Tap Add a task to fill the plan. Besides the name, each task has:

- **Due.** Count it from the event, such as "3 weeks before", "On the day" or "1
  day after". Or pick On a date for a day that never moves, such as when a
  booking closes.
- **Days early to show it.** How long before its due day it first shows up. It
  starts at 7. Until then, only the plan's page shows it.
- **Who.** It starts with nobody, so anyone can take it.

The form stays open after each task, so you can add several in a row.

### If the date moves

Tap Change the plan and pick the new first day. Every unfinished task that counts
from the event moves with it. A task with an exact date stays, and so does a task
someone already did. The last day moves too, so a week away stays a week.

If the plan came from Cody's offer and the event moves on the calendar, the plan's
page says "The date moved". Tap Move the plan to take it along, or Leave it. The
plan never moves by itself.

### Where a plan's tasks show

![A plan's card on the Summary page](images/plan-card.webp)

Each plan has its own card on the Summary page. It names up to 3 tasks that are
ready and are yours or nobody's. Tap the box when one is done, or "I'll take it"
to make it yours. Tap the plan's name to see the rest.

The card goes away while there is nothing to do and the event is more than a week
off. It comes back by itself. A plan made from Cody's offer also shows its card on
the day someone makes it and the day after.

A plan's tasks stay out of Yours tonight, Just one and the Chores list, so a trip
doesn't bury tonight's chores. They still show in the evening nudge, on the
Family page and on the Calendar page, and they pay points like any other task.

### When a plan is over

The day after the event's last day, the plan's card changes. It says "The trip is
over. 3 tasks are left." Everyone sees it, whoever has the tasks.

![A plan that is over, on the Summary page](images/plan-over.webp)

Those tasks stop showing as late, and they leave the evening nudge and every list of
what is ready. A task due after the event, such as "Unpack", stays until its own day
has passed.

Tap Close the plan, on the card or on the plan's page. A list of the tasks opens. Keep
it and Drop it only count once you tap Close the plan at the bottom.

![Closing a plan](images/close-plan.webp)

- **The box.** Tap it if the task got done after all.
- **Keep it.** The task leaves the plan and becomes a [task](#tasks) of its own, with
  no due day. It keeps its person.
- **Drop it.** The task goes away. So does every task you give no answer for.
- **Save as a template.** Keeps the list for next time. If the plan came from a
  [template](#templates), the button says Update the template, and you see what would
  change in it first. The list still has every task, also the ones you drop.

The first one of us to close the plan settles it, and the card goes away for everyone.
Find closed plans on the Plans tab. Set Show to Closed.

A plan closes by itself when nothing is left to do. It also closes after 7 days with
no answer, and drops what is left. It never drops a task before its own due day.

[History](#history-and-undo) lists the tasks that were dropped. One Undo there opens
the plan again and brings back the tasks, both the dropped and the kept ones.

### Remove a plan

Tap Remove this plan at the bottom of its page. Cody asks first, because its tasks
go too. Undo on the
[History](#history-and-undo) page brings the plan back with its tasks.

## Sunday reset

Sit down together once a week, talk about the days ahead, and let Cody write it
up. Tap "Plan the week" on the Summary page, or tap the notification that comes on
Sunday at 6:00 p.m. It works on any day. From Thursday on, it plans the coming
week. Before that, it plans the week you're in.

### Talk

![Talking, with the words as they arrive](images/reset-talk.webp)

1. Put the phone on the table between you and tap the big microphone.
2. Talk through the list under "Talk about": last week's wins, what slipped, and
   what the calendar holds.
3. Your words show up in the box. Fix any of them, or type instead.
4. Tap Done talking.

- **Listening** shows while Cody hears you. Tap the button to pause, and tap it
  again to carry on. The screen stays on.
- Cody hears everyone but doesn't know who is who. Say names, such as "Sam takes the
  bins". If it matters and nobody said, Cody asks.
- If no words come for a while, Cody says so. Tap pause, then start again. On an
  iPhone, listening can go deaf after a break. If a restart doesn't help, close Cody and
  open it again. Your words are still there.
- The microphone on your phone's own keyboard works in the box too.
- The words next to the button, such as "Sonnet 5.5 High", pick the model for this
  reset. See [Model, thinking and style](#model-thinking-and-style).

### Answer Cody's questions

![One of Cody's questions](images/reset-question.webp)

Cody asks only about gaps: who does something, when, or two things that clash. Tap
an answer, type your own, or skip it. Then tap Show the changes. Cody may ask up to
three more, once.

### Look over the changes

![The changes Cody proposes](images/reset-changes.webp)

Every change is in one list, with what it is now and what it will be. Nothing is
saved yet.

- Untick anything you don't want.
- Tap Edit to change a name, a person, a day or a plan's tasks.
- "This time only" gives a chore to someone for the next time it comes up. A chore that
  comes every day goes back the day after.
- Change the week's note if you like. It goes in [Notes](#notes), with the changes
  you saved under it.

Tap the Save button at the bottom. To take one change back later, undo it in
[History](#history-and-undo).

### What happens to what you said

It stays on the phone you used until you save, and then it's deleted. If you stop
halfway, it waits there for a day. Cody reads it to write the questions and the
changes, and never saves it. If it holds something that looks like a password or a
card number, Cody shows you the words and won't read any of it until you take them
out.

## Just one

Just one shows a single chore from your list, full screen. You don't have to
choose. Open it from the Just one button on the Summary page or the Chores
page.

![Just one](images/just-one.webp)

- **Done.** Marks it done. Cody then asks "One more?". Say Yes, or "That's
  enough".
- **Not this one.** Skips to another chore.
- **Roll the dice.** Lets chance pick. Chores that have waited longer come up
  more often, and chores with a "goes first" [tag](#tags) count double. You get one roll and one reroll
  per chore.

With Low battery on, Just one only picks low-energy chores.

## Start, and doing chores together

Tap Start when you begin a chore. A stopwatch runs on it. When you mark it
done, Cody records how long it took. If it beat your best time, it says so.
Tap Stop to stop without finishing.

Starting a chore also lets the others join you:

- Their Summary page shows you under Tidying now, with a Join button.
- Join lets them pick one of their own chores and start it next to yours.
- Each person who finishes a chore in a joined session earns 1 extra
  [point](#points-and-perks).

The others only get a notification about it if they turned on "Tell me when
someone starts a chore" in Settings. It starts off.

## The 15-minute tidy

The 15-minute tidy is a shared timer for the whole family. One person taps
Start 15 minutes on the Summary page. Everyone sees the clock count down. When
it ends, you're all off duty for the night. Tap Stop early to end it sooner.

## Family

The Family page shows the whole household side by side. It never ranks people.

![The Family page](images/family.webp)

- **Handoffs.** Every open handoff that involves you. See
  [Ask for a hand](#ask-for-a-hand).
- **Tonight.** Each person's chores and tasks left tonight, roughly how long
  they'll take, and how many they've done today.
- **Up for grabs.** Tasks that nobody has yet and that are ready to do. They
  count on nobody's list. Tap "I'll take it" to make one yours. A task in a
  [plan](#plans) carries the plan's name. See [Up for grabs](#up-for-grabs).
- **The split.** How the week's repeating chore time divides between people, as
  one coloured bar. Tasks don't count here, because they don't come back. A chore
  with no time yet counts as 10 minutes. Time a chore with Start once and the
  split gets sharper.
- **Areas.** Every area, how much weekly time it takes, and its owner. Change an
  owner here to rebalance the split.

### Ask for a hand

Need someone to take one of your chores this time? Ask.

1. On the Family page, tap Ask for a hand.
2. Pick the chore and the person.
3. Tap Ask.

They get a notification, and the ask shows on their Summary and Family pages.
They tap Take it or Not this time.

- **If they take it**, the chore is theirs until someone marks it done. Then it
  comes back to you for next time.
- **If they say no**, it stays yours. Cody tells you either way.
- **Before they answer**, you can tap Cancel.
- **After they take it**, they can tap Give it back.

A handoff covers one round only. To give a chore away for good, change Who does
it on the chore's page.

## Calendar

The Calendar page shows every calendar shared with Cody's Google account. Cody
only reads them. It can't add, move or delete an event. Change events in Google
Calendar as usual, and Cody shows the change within about a minute.

- **Today, Week and Month.** Pick a view at the top.
- **Arrows.** Step back or forward. Today jumps back to now.
- **Coloured chips.** One per calendar, plus one for chores. Tap a chip to hide
  or show that calendar.
- **Overlaps.** A day with two events at the same time shows an "overlapping"
  tag.
- **Holidays and no-school days** show as a label under the day, not as events.
- **Chores and tasks** show on the days they fall due. A task shows on its Due by
  day, even before its Show from day. Daily chores show only on today, as
  one line. You can mark a chore done right from the calendar.

Tap an event to see its details: where, notes, guests, a video link, and how
it repeats. Cody fetches these from Google when you tap and doesn't keep them.

### Keep something from Cody

- **A whole calendar.** Stop sharing it with Cody's Google account. Cody loses
  access at once.
- **One event.** Mark it Private in Google Calendar. Cody sees only its time.
- A calendar shared as "free and busy only" shows its events as Busy.

Cody can't find a private or Busy event by name when you ask about it in chat.

## Ask Cody

Tap the round button on any page to chat with Cody.

![A chat with Cody](images/chat.webp)

### What Cody can do in chat

- Answer questions about chores, tasks, areas, notes, the calendar and recent changes.
- Find an event by a word in its title, up to a year ahead. One you added in
  the last 10 minutes may not turn up yet.
- Add a chore, or a task with the day it shows from and the day it's due by.
- Mark a chore or a task done.
- Give a chore or a task to someone, or back to the area's owner.
- Read, add and change notes.
- Suggest steps for a big chore. They show in the chat for you to edit and
  save.
- Write the list of tasks for a [plan](#look-over-codys-list). You look it over
  and save it. If you don't say when it is, Cody looks on the calendar, or asks.
  It starts from one of our [templates](#templates) or past plans when one fits.
- Look something up on the web. The answer ends with the pages it used.
- Answer questions about how Cody works, from this guide.

Some things to try:

- "What's left for me tonight?"
- "What is folding the laundry waiting for?"
- "When is the dentist?"
- "When is the beach trip, and what else is on that week?"
- "What's happening this weekend?"
- "Add a weekly chore to clean the fridge."
- "Add mowing the lawn every week from April to October."
- "Add a task to renew the passports by March 10."
- "Give the bathroom chores to me."
- "Break down cleaning the garage."
- "We're going to the coast on June 12 for a week. Help us get ready."
- "What size air filter do most furnaces take?"
- "How do I turn off the evening reminder?"

Every change Cody makes shows on the History page with a Cody tag, and you can
undo it.

### What Cody can't do in chat

Do these yourself in the app:

- Remove a chore or a task, or change how often it repeats or its dates.
- Change a [plan](#plans) you already saved, or add a task to one.
- Make, change or remove a [template](#templates).
- Say that one chore [waits for another](#when-one-thing-waits-for-another).
- Ask for a hand, or answer someone's ask.
- Buy, add or use perks.
- Change settings.
- Change the calendar. Cody only reads it.

Cody can search the web, but it can't open a page. Tap a link in its answer to
read the page yourself.

### Past chats

The clock button at the top of the chat lists your past chats. Search finds a
chat by any word in it. You can reopen, rename, pin or delete a chat. The pencil
button starts a new chat. Each person sees only their own chats.

### Files and photos

Tap the paperclip to attach photos, screenshots, PDFs, text files or Word
files. You can attach up to 10 at once, up to 25 MB each. A photo of a school
letter or a screenshot of a schedule works well.

Cody deletes every file's contents 30 days after you attach it. The chat keeps
the file's name. Never attach a photo of a card, a password or a bank
statement.

### Voice typing

Tap the microphone to talk instead of type. Your words appear in the box, and
you read them before you send. On iPhone, Safari sends the sound to Apple to
turn it into words, the same as the keyboard's microphone. Cody never gets the
sound.

### Model, thinking and style

The words next to the Send button, such as "Sonnet 5.5 High", say which model
answers and how long it thinks. Tap them to change:

- **Model.** Haiku is quick and cheap. Sonnet is the usual one. Opus is the most
  capable and costs the most. Sonnet and Opus come in two versions. 5.6 is newer
  and costs the same. Anthropic, the company behind the models, keeps what you
  send to Opus 5.6 for 30 days.
- **Thinking.** From Low to Max. More thinking is slower and costs more.
- **Style.** How Cody talks to you. This applies to all your chats.

| Style          | How Cody talks                                 |
| -------------- | ---------------------------------------------- |
| Plain          | Short, clear sentences. The usual voice        |
| Just the facts | As few words as possible                       |
| Friendly       | Warm and encouraging, with a little humour     |
| For kids       | Simple words, short sentences, and cheering on |
| BIG LIZ        | Plays a gracious, dutiful and very dry queen   |
| Slang          | Slang, memes and a lot of emojis               |
| Match my theme | Talks like your theme looks                    |

Style only changes Cody's chat replies. Chores and notes it saves stay plain.

## Notes

Notes are what Cody knows about each of you and the house, in plain words.
Anyone can read and change any note.

![The Notes page](images/notes.webp)

- Notes are grouped by Household and by person.
- Tap New note. Give it a title, say who it's about, and write it.
- Tap a note to change it. Tap Save when you're done, or Delete to remove it.
- If Cody learns something wrong, open the note and fix or delete it.
- Each [Sunday reset](#sunday-reset) adds a note, such as "Week of January 11". Cody
  reads only the newest of those.

### Sensitive notes

Tick "Sensitive" for anything about health, money or a child's details. Cody
leaves a sensitive note out of what it sends to the AI, unless someone asks
about that subject directly. Its title stays off the History page.

### Cody's questions

A new person gets a few questions about their days, the chores they like and
dread, and how they want reminders. Answer as many as you like. It takes about
two minutes. Your answers become a note about you, called "Getting to know"
and your name, so you can change them later.

The questions show on the Getting started card and at the top of the Notes
page. Tap "Don't ask again" to skip them.

## Points and perks

Points and perks start off, and Cody doesn't mention them. To see them, open
Settings and tick "Show points and perks" under Points and perks. The choice is
yours alone. Nobody else can make it for you, and it changes nothing for them.

![The setting that shows points and perks](images/settings-points.webp)

Doing chores earns points. You spend points on perks, small treats the family
agrees on, such as picking the movie.

Points add up for everyone all the time, also while they are off. The day you turn
them on, your whole balance is there. Turning them off again deletes nothing.

If someone uses a perk that needs you, such as "Skip dishes for a night", you get a
notification even with points and perks off. Without it, their perk would be worth
nothing. You don't hear about perks people buy or put on sale.

### How points work

Once points are on, every chore shows its points. Tap the points to see the receipt, one line per
reason. One chore pays at most 15 points.

| Line         | Points                                                                                   | Who gets it                            |
| ------------ | ---------------------------------------------------------------------------------------- | -------------------------------------- |
| Effort       | Low 1, medium 2, high 3                                                                  | Everyone                               |
| Size         | +1 for every 15 minutes it usually takes, up to +4. A guessed time counts for +1 at most | Everyone                               |
| On time      | +1 when done on or before the day it's due                                               | The person it belongs to               |
| Rescue       | +1 for each day it waited past due, up to +5                                             | Anyone except the person it belongs to |
| Together     | +1 when done in a joined session                                                         | Each person who finishes a chore in it |
| Tags         | What each of its [tags](#tags) adds, up to +3 for all of them. Minimum adds 1 to start   | Everyone                               |
| Welcome back | +2 on your first chore after 3 or more quiet days                                        | The person doing it                    |

A chore pays once each time it comes round, and a task pays once. A task counts
as waiting only after its Due by day. Leaving your own chore late never
earns you more. A chore nobody owns pays the rescue to anyone.

### Perks

![The Perks page](images/perks.webp)

The Perks page shows your points, the perks you own, and the perks on sale.

- **Buy.** Spends the points. The perk then waits under Your perks. A perk you
  can't afford yet shows how many points to go.
- **Use.** When you want to cash it in, tap Use. Cody tells the family it's
  time to honor it. Nobody has to approve.
- **Add a perk.** Puts a new perk on sale until someone retires it.
- **Edit and Retire.** Change a perk's name or price, or take it off sale.
  Perks people already own stay theirs.
- **Ask Cody.** Cody suggests a set of perks for today, this week or this
  month, priced from how fast everyone earns points. Add an idea if you like,
  such as "something outdoors". Untick, rename or reprice, then confirm.
- **Past perks.** Every perk so far and how often it was bought. Offer again
  puts one back on sale.

Bought something by mistake? Undo it on the History page. A perk you already
used can't be refunded until you undo the use first.

Settings has "Most a perk may cost in money". Cody never suggests a perk that
needs buying something over that amount.

## History and undo

The History page lists every change anyone made, newest first, grouped by day.
Changes Cody made carry a Cody tag. With [points and perks](#points-and-perks) off, the
list leaves out what chores paid, and the perks people buy and sell.

![The History page](images/history.webp)

- **Find.** Search for words in a change, such as "dishes".
- **Who.** Everyone, you, or one person.
- **Made by.** Anyone or Cody, By hand, By Cody, or Setup.
- **What.** Everything, or one kind of change.
- **When.** Today, Last 7 days, Last 30 days, or All time.
- **Sort.** Newest or oldest first.
- **Show more** at the bottom loads older changes.

### Undo

Tap Undo next to a change to reverse it. You can undo:

- adding, changing, finishing or removing a chore
- saving a chore's steps
- adding or removing something a chore waits for
- making, changing, closing or removing a plan
- saving, changing or removing a template
- saying no to a plan Cody offered
- saving what you told Cody, all of it at once
- keeping something Cody made
- changing an area, or removing one
- adding, changing or deleting a note
- adding, changing or retiring a perk, and putting one on sale
- buying a perk, and using one

An undo is a change too, so it shows in History and you can undo it. If
something changed again since, undo the newer change first.

One action that touches many things is one line with one Undo. Moving a plan
says "Moved Beach trip to June 12, 2027 with 9 tasks", and Undo moves them all
back. Finishing a task late is one line too, with the tasks it moved, such as "Sam
did "Pick the dates". 2 tasks waiting for it moved later".

Closing a plan is one line as well. The names of the tasks it dropped are under it.

What you told Cody is one line too, such as "Told Cody about the house, which made 42
chores and 24 tasks". Its Undo says how many things go and how many stay before it does
anything.

Undoing a plan you made asks first, because it removes the plan with every
task in it. It works even if some of the tasks are done.

Some things have no Undo button because they have their own way back. A
handoff has Cancel and Give it back. A running timer has Stop.

### High fives

When someone else finishes a chore, a High five button shows next to it on the
Summary and History pages. Tap it to say thanks. They get a notification, and
the Me page counts the high fives you got this week.

## Me

The Me page is about you:

- **Profile.** Your name, the login you sign in with, and the areas you own.
- **My totals.** Chores done this month and in all, and high fives this week.
  These only go up. Cody never shows a streak or a missed count.
- **All my chores and tasks.** Every chore and unfinished task that is yours.

With [points and perks](#points-and-perks) on, it also shows:

- **My points.** Your balance and your recent points.
- **My perks.** Perks you bought and haven't used yet.

## Settings

Most settings have two columns. The family default applies to everyone. Tick
Override under "Just me" to set your own value instead.

![The Settings page](images/settings.webp)

### Notifications on this device

At the top. It says whether notifications are on for the phone in your hand,
with buttons to turn them on, turn them off, or send a test. Each phone is set
separately.

### Notifications

| Setting                             | What it does                                                             | Starts    |
| ----------------------------------- | ------------------------------------------------------------------------ | --------- |
| Evening nudge                       | One notification with tonight's chores. Nothing comes if nothing is due  | On        |
| Nudge time                          | When the nudge comes                                                     | 8:00 p.m. |
| Days of warning for a task          | How many days before a [task](#tasks) is due the nudge starts to name it | 3         |
| Sunday reset                        | One notification to plan the week. Nothing comes once someone has        | On        |
| Sunday reset time                   | When it comes on Sunday                                                  | 6:00 p.m. |
| Tell me when I'm assigned a chore   | When someone gives you a chore, a task or an area. Handoffs too          | On        |
| Tell me when someone starts a chore | So you can join in                                                       | Off       |
| Tell me when someone high-fives me  | When someone high-fives a chore you did                                  | On        |
| Tell me when someone buys a perk    | When someone else spends points                                          | Off       |
| Tell me when someone uses a perk    | So you know to honor it                                                  | On        |
| Tell me about new perks             | When a new set goes on sale                                              | Off       |

The three about perks show only if you turned on [points and perks](#points-and-perks).

### Theme

Pick how Cody looks. Each theme changes colour, type, shape and motion, and
each has a light and a dark version.

![The theme choices](images/themes.webp)

- **Themes.** Rainier, Orcas Island, Bainbridge, Black Mesa, Black Mesa v2, Jet Age
  and Jet Age v2.
- **Light or dark.** Auto follows your phone.
- **The theme's own switches.** Black Mesa v2 has two, for sounds and for smoother
  graphics. Jet Age v2 has one, for sounds. They start off, and each one is for this
  phone only.

Your choice is yours alone. The card also offers to use the family default, or
to make your choice the family default.

### Rainier, Orcas Island and Bainbridge

Three themes from Washington, printed on paper. Rainier is the one you start with.

- **The picture on your Summary page follows the sun** over Puget Sound. It goes from
  morning to night with the real sky, whichever of Light or Dark you use.
- **Finish a chore** and something crosses it: the trail, an orca or the ferry.
- **Finish your whole list** and you get a picture in its place.

If you had a theme that is gone, you see Rainier now. Your other settings are as they were.

### Black Mesa v2

This theme changes how the app is laid out, not only its colours. Everything
still works the same way.

![Black Mesa v2 at night](images/black-mesa-v2.webp)

- **Every area is a room** in one building. The number beside a room's name is how
  many chores are due there. A dark room has work waiting. A lit room is done.
- **Tap a room** to see its chores.
- **Each chore has a switch.** Flip it when you're done, and the lights come on in
  that room. Flip it back, or tap Undo, to undo it.
- **The clock** beside a chore starts it, so the others can join in.
- **On Chores**, the picture goes from room to room as you scroll.
- **On Calendar**, a tram stops at the day you're looking at. Tap a day to go there.
- **A plan** is a rocket, with the days left before it goes.

### Jet Age v2

This theme changes the layout too. The house is a globe on an airline's desk in the
1960s.

![Jet Age v2 at night](images/jet-age-v2.webp)

- **Every area is a country**, and every chore is an airport with a three-letter code
  made from its title. "Run the dishwasher" is DSH.
- **Each person is a plane** in their own colour. Mark a chore done and your plane
  flies there. By Sunday the globe shows who went where all week.
- **The round light** beside a chore marks it done. Press it again to undo.
- **Tap a chore** on the board for its details and Start.
- **The seat-belt sign** is lit until tonight's minimum is done.
- **The lamp switch** changes light and dark for you.
- **The amber key** with the spark opens the chat with Cody.
- **On Family**, tap a person to see only their week on the globe.

### Briefs

Whether each brief comes on its own, only when you ask, or not at all, and what
time it comes. See [Briefs](#your-briefs).

### Plan offers

Under Plans. What Cody does when it [spots an event](#when-cody-spots-an-event), and
how early.

| Setting                        | What it does                                        | Starts       |
| ------------------------------ | --------------------------------------------------- | ------------ |
| When Cody spots an event       | See below                                           | Offer a plan |
| Offer trips this early         | Weeks before the first day, from 1 to 26            | 6            |
| Offer birthdays this early     | The same, for birthdays                             | 3            |
| Offer holidays this early      | The same, for holidays                              | 4            |
| Offer visitors this early      | The same, for people coming to stay or coming over  | 2            |
| Offer school events this early | The same, for things like a science fair or concert | 3            |

- **Wait until I ask.** Cody offers you nothing. You can still make a plan.
- **Offer a plan.** Cody asks first, and writes the list when you tap Make a plan.
- **Draft a plan.** Cody writes the list ahead of time, so it is ready when you
  look. Each list costs about 2 cents. Cody writes one for each event, however many
  of us chose this, and two a day at most.

### Chat

"How Cody talks in chat" sets your chat style. See
[Model, thinking and style](#model-thinking-and-style).

### Points and perks

"Show points and perks" turns them on for you. It starts off, and has no family default.
See [Points and perks](#points-and-perks).

With it on, "Most a perk may cost in money" caps what Cody suggests. 0 means nothing that
costs money.

### For whoever runs Cody

A closed section at the bottom. It holds the default chat model and thinking
level, what Cody has cost this month, and whether the background jobs ran,
such as last night's backup. Everyone can see it. Most people never need it.

## Notifications

Cody sends a notification when:

- **Your brief is ready.** See [Briefs](#your-briefs).
- **It's evening and you have chores due.** One nudge at your nudge time. If
  [minimum evening](#the-minimum-evening) chores are due, the nudge is titled
  "Tonight's minimum". Chores with any other "goes first" tag come next. It ends with
  the first step of a chore, so you know where to start. Nothing comes if nothing
  is due.
- **It's evening and a task has nobody.** The same nudge tells everyone, such as
  "Nobody has "Book the pet sitter" yet." See [Up for grabs](#up-for-grabs).
- **It's Sunday at 6:00 p.m.** and nobody has done the week's
  [Sunday reset](#sunday-reset).
- **A Sunday reset gave you something new.** One notification for all of it.
- **Someone gives you a chore** or an area.
- **Someone asks you for a hand**, and when they hear back.
- **Someone high-fives you.**
- **Someone uses a perk that needs you.** This one comes even if you have
  [points and perks](#points-and-perks) off.

A chore from [Tell Cody](#tell-cody) sends none of these until someone
[checks it](#check-what-cody-made).

Three more start off: someone started a chore, someone bought a perk, and new
perks are on sale. Turn any of them on in Settings. The two about perks come only
while you have points and perks on.

Tap a notification to open Cody on the right page. On Android, a chore
notification also has Start and Later buttons. Later sends it again in an hour.
iPhone doesn't show these buttons, so tap the notification instead.

## What Cody doesn't do yet

These are planned but not built:

- **Reading forwarded mail.** Forwarding mail to Cody's address does nothing
  useful yet.

Cody also never sends email and never changes the calendar.

## Your information

Cody is built to be private and still useful. Here is exactly where things go.

- **Where it lives.** Our chores, notes, chats and settings sit in one file. It
  runs on a computer at home for now, and later on a small server rented from a
  hosting company. That company runs the machine, so it could in principle read
  the disk.
- **Who can reach it.** Only phones on our Tailscale network. Nothing is open to
  the internet, and there is no website anyone else can find.
- **What goes to Anthropic.** Cody's AI is Claude, made by Anthropic. When you
  chat or tap a spark button, Cody sends your question to
  Anthropic. To write a brief, it sends the events, your chores and the notes
  that aren't marked sensitive. It also sends what it looks up to answer, such as the chores, notes
  or the week's events, and any file you attach. To find an event months away,
  Cody's own server searches the calendar and sends only the matches, 20 at
  most. To write the list for a plan, it sends what you said, our names, our tags,
  the tasks that aren't done yet, how much each of us has to do, and our templates
  and past plans. In Tell Cody, it sends what you said and answered, our chores and
  plans, and the titles and first words of our notes that aren't sensitive. In a Sunday reset, it sends what we said and answered, our chores and
  plans, and the events up to the end of that week. Under Anthropic's terms for paying customers, they don't train
  their models on it. Pages, buttons and lists without the spark send nothing to Anthropic.
- **What goes out by itself.** Your briefs, and once a day, the titles of new events
  on the shared calendars, with how many days each lasts. Cody asks Anthropic which
  of them are trips, birthdays and the like, and asks about each event once. To write
  a list for one, it sends that event's name and days again. Private and Busy events,
  public holidays and anything that repeats more than once a year stay home. If everyone picks "Wait until I ask" in [Settings](#plan-offers), no titles go.
- **What Cody keeps about events.** For each one it looked at, Google's ID, the
  kind, the first day, and what we answered. It doesn't keep the title. Two things
  Cody writes can name an event: a brief, and a list it wrote ahead of time because
  someone chose "Draft a plan". It deletes that list once we make the plan, once
  nobody wants it, or when the event is gone.
- **What a web search sends.** When Cody looks something up, a few search words
  go out through Anthropic's search. Cody is told to leave out our names, our
  address, and anything from the notes or the calendar. If you ask about a
  health question, the topic goes in the search, but not whose it is.
- **What Google holds.** Cody has its own Google account. It can see only the
  calendars we share with it. It never signs in to your account.
- **What Cody never stores.** No passwords, account numbers, card numbers or
  keys. This is built into the code. If you type one into a chore, a note or a
  chat, Cody refuses to save it and says so.
- **Sensitive notes.** Mark a note sensitive and Cody leaves it out of what it
  sends to Anthropic, unless someone asks about that subject directly.
- **Files.** Cody deletes attached files 30 days after upload.
- **Voice typing.** Your phone turns speech into words. Android sends the sound to
  Google to do it, and an iPhone may send it to Apple. Cody never gets the sound.
- **What we say in a Sunday reset or to Tell Cody.** It stays on the phone until we
  save, or for a day if we stop halfway. Cody's server and the backup never keep it. What
  stays is what we saved.
- **The backup.** Every night at 3 a.m. Cody makes a copy, scrambles it with a
  password only we have, and sends it to a backup company. They store something
  they can't open.
- **No microphone in the house, no camera.** Cody listens only after someone taps a
  microphone in the app, and it shows when it does. Otherwise it knows what we
  type, share or attach.
- **You can see everything it does.** The History page lists every change, by
  whom, and marks the ones Cody made. You can undo any of them.

## When something goes wrong

**Cody won't load.** Open the Tailscale app and check it says Connected. Turn
on VPN On Demand so this happens by itself. If Tailscale is connected and Cody
still won't load, Cody may be down. Tell whoever runs it.

**No notifications on iPhone.** Open Cody from the Home Screen icon, not
Safari. Then check Settings, under Notifications on this device. If it says
notifications are blocked, open the iPhone Settings app, find Cody, and allow
notifications. Then tap Send a test.

**No evening nudge.** The nudge only comes when you have chores due, or
when a task that nobody has is due soon. Check that Evening nudge is on and the
nudge time is right.

**I marked the wrong chore done.** Open History and tap Undo on that line.

**Cody changed something I didn't want.** Open History, find the change with the
Cody tag, and tap Undo.

**Cody said it can't save something.** It looked like a password, an account
number or a card number. Leave that part out and try again.

**The calendar is empty or says it isn't connected.** Cody lost its link to
Google, often after a password change on Cody's account. Tell whoever runs
Cody.

**Something else is wrong or confusing.** Say so. Complaints in the first few
weeks are how Cody gets better.
