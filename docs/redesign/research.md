# What other apps can teach Cody

Researched 23 December 2026, for the next design mock. Fourteen apps, their own help
pages and screens, and about 3,500 recent App Store reviews. Nothing in `app/` changed.

## The answer

**Keep Days.** The evidence supports the pick, the List page and the search box. Three
parts of it need to change before the next mock:

1. **The week is written as running text.** Days names 24 chores on its first phone
   screen. Only 7 have a row of their own. The other 17 run together in sentences at
   13.8 pixels. No app here whose week I could see writes it that way. Start each person
   on a line of their own.
2. **The Week page makes half and half the goal.** Its caption says "An even week mirrors
   itself". Research on couples says a split feels fair when both people agreed to it, not
   when it is equal. Show the week against what the two of you agreed.
3. **The Month link needs a design.** People want a month on top and the chosen day under
   it. Apple hid that view this autumn, and its reviews show how it went.

**The idea worth the most is not a layout.** Cody should pick what fits tonight and let
the rest wait. That covers "what to do now", "thinks for you" and "less to keep track of".

Days also carries one thing Cody's own rules forbid. The List page has a view called
"Late 4". That is a missed count, and the decision "Count what got done, never what got
missed" in [DECISIONS.md](../DECISIONS.md) rules it out.

## Ten ideas, ranked

"In Days" means the second mock draft on the branch `redesign`, commit `7a1e33c`. Cost is
the work in Cody, small, medium or large.

| # | Idea | From | Page | In Days? | Cost |
|---|---|---|---|---|---|
| 1 | Fit tonight to the time you have | Sunsama, Sweepy | Days | Partly | Medium |
| 2 | Each person starts their own line in a day | Things, Apple | Days | No | Small |
| 3 | A slipping chore becomes one question | Sunsama, Google, Tody | Days, Sunday reset | No | Medium |
| 4 | Let some chores take turns | Tody, Skylight | A chore's sheet, House | No | Large |
| 5 | Show the split against what you agreed | Tody | House, Sunday reset | Partly | Small |
| 6 | One Add box that shows what it understood | Todoist, Apple, Things | Add | Mostly | Small |
| 7 | A week strip that stays put, and a month with the day under it | Todoist, Apple | Days | No | Medium |
| 8 | Useful without opening it | Cozi, Skylight | Notifications | No | Small |
| 9 | Views stay how you left them | Linear, Notion, Todoist | List | Mostly | Small |
| 10 | The house stands still while you're away | Sweepy, Tody | Plans, Days | No | Medium |

### 1. Fit tonight to the time you have

**What they do.** Sunsama adds up the time each task needs and
[warns you when the day holds too much](https://www.asianefficiency.com/schedule-management/sunsama-review/).
Its reviewer calls that the best part of the app. Sweepy lets you
[set how much you want to clean on each day of the week](https://sweepy.com/), then makes
a list to match.

**What changes in Cody.** Each person sets a time for each weekday, such as 30 minutes on
Tuesday and 60 on Saturday. Cody fills it in this order: Minimum chores, chores that go
first, then what has waited longest. A line says "The rest can wait", and the rest is
below it. You can pull a chore up or push one down.

Days already draws that line, but only after the Minimum chores. Cody already learns how
long a chore takes. The pick runs in code, so it costs nothing per day.

**Risk.** Sweepy won't make a list when the time is too short, and a reviewer called that
"stupid". Always show at least one chore, and never hide the rest. Cody can't tell whose
event is whose, so it must not guess who is busy tonight.

### 2. Each person starts their own line in a day

**What they do.** Things puts events in small type at the top of a day and gives every
to-do its own row. Its [published Today screen](https://apps.apple.com/us/app/things-3/id904237743)
holds 5 events and 8 to-dos. Apple's [shared list widget](https://apps.apple.com/us/app/reminders/id1108187841)
groups 10 one-line reminders under two names.

**What changes in Cody.** Events come first in a folded day. Then your initial starts a
line, and the other person's initial starts the next. A long line wraps. A tap still opens
the day into rows. Your rows for tonight stay as they are.

I tried this on the second draft. Every name stays, and the six days grow from 486 to 560
pixels. Two whole days still fit on the first screen. I also tried cutting each person to one
line. That hides 8 of the week's 22 chores, so I'd leave the names in.

**Risk.** A little more height. Ideas 1 and 7 give it back.

### 3. A slipping chore becomes one question

**What they do.** Sunsama moves unfinished tasks to the next day. After more than four
days in a row it [puts them in an archive](https://help.sunsama.com/docs/usage-guides/archive),
and suggests you drop them, move them or make time. Google calls old tasks
["Pending tasks"](https://support.google.com/calendar/answer/9901136), a word with no blame
in it.

**What changes in Cody.** Add "Not tonight" to a chore. It comes back on its next normal
day. When a chore has slipped three rounds, it leaves the nightly list. Cody then asks its
owner once, in the Sunday reset: keep it, do it less often, hand it over, or drop it.

This joins two open issues,
["Not tonight" without guilt, and slip patterns](https://github.com/dnorris823/Cody/issues/42)
and [Monthly review of chores that keep slipping](https://github.com/dnorris823/Cody/issues/43).
It moves the second one from a page of its own into the reset.

**Risk.** A chore could vanish quietly. Keep it in List, under "Asking on Sunday". Never
apply this to a Minimum chore or a task with a due day.

### 4. Let some chores take turns

**What they do.** Tody can
[rotate a chore to the next person each time](https://todyapp.com/). Skylight has
[Up for Grabs](https://skylight.zendesk.com/hc/en-us/articles/49525040352795--Feature-Up-for-Grabs-Tasks)
for chores anyone can do.

**Why it matters.** Daniel Carlson at the University of Utah used two national surveys.
Couples who [equally shared more of the same tasks](https://contemporaryfamilies.utah.edu/publications/posts/2022/april/egalitarian-relationships-brief-report.php)
felt fairer and were more satisfied. Women in couples who split the work evenly, but shared
no task, were no more satisfied than women who did it all. It is a link and not proof of
cause. Cody's areas do the opposite, because one person owns all of the kitchen.

**What changes in Cody.** "Who does it" gains two choices. "Take turns" moves the chore to
the other person when it is done. "Whoever gets to it" shows a repeating chore to both.
Today only tasks can be up for grabs. The row says "Your turn", and area owners stay for
everything else.

**Risk.** This touches due dates, handoffs, points and the split. It can also blur who
notices a job. Use it for the few chores nobody likes, not as the default.

### 5. Show the split against what you agreed

**What they do.** Tody's FairShare lets a household
[agree on a split and then shows a monthly target](https://todyapp.com/) for each person.
Its [release notes](https://apps.apple.com/us/app/tody/id595339588) say clear goals avoid
"subtle feelings of imbalance". A Tody review shows the other side. The team part "seemed
to keep score - not great for spouses".

**What changes in Cody.** In a Sunday reset, the two of you say what feels right, such as
55 and 45. House then says "Close to what you agreed" or "Sam has carried more than you
agreed". The bar stays. The caption about an even week goes. So does the line "If Alex
took Cat, it would be 52% and 48%". Cody can offer that in the reset, where both are
present.

**Risk.** Tody turns the target into a monthly contest. Keep the split off Days, off the
notifications and off the List. Don't count who finished more.

### 6. One Add box that shows what it understood

**What they do.** Todoist reads a line such as "Team standup notes every Monday +Maria",
[marks the words it understood](https://www.todoist.com/help/articles/use-task-quick-add-in-todoist-va4Lhpzz),
and lets you tap one to turn it back into plain text. In iOS 27 Apple's Reminders
[fills in the date, time and place](https://www.macrumors.com/guide/ios-27-calendar-reminders/)
from a sentence. Things lets you
[drag the plus button onto a day](https://culturedcode.com/things/features/).

**What changes in Cody.** Days has the box, and it works. "Buy wipes by Friday for Sam"
filled the day and the person, for 2 taps. Today's form takes about 8. Add three things: mark
the understood words in the line, undo one with a tap, and put a plus on each open day that
fills in its date. Keep the box open after each one.

**Risk.** It will misread a name such as "Friday folder". The mark and the tap fix that.
Do this in code, not with the AI, so it is instant and free.

### 7. A week strip that stays put, and a month with the day under it

**What they do.** Todoist keeps a
[week picker at the top of Upcoming](https://todoist.com/help/articles/360000031019). Tap a
day, and the list goes there. Apple's Calendar has the same strip over its day view.

**Why it matters.** The mocks' own README names the weakness of Days: "A busy evening
pushes the week down." A strip of seven days, each with its minutes, fixes that in about 50
pixels. The minutes are already in the second draft, one per day line.

**The month.** Of the 300 newest reviews of Apple's Calendar, back to August, 232 gave one or
two stars. iOS 27 came out in September. Several ask for the month on top with the day's list
below. One blog post on
[how to get that view back](https://blog.knis.jp/en/ios_27_calendar/) is full of thank-yous.
Cody's Month should open that way.

**Risk.** The strip takes a row from a page that counts rows. It earns that only if it
stays in place while the page scrolls.

### 8. Useful without opening it

**What they do.** Cozi sends a [daily or weekly agenda by email](https://www.cozi.com/faq/).
Skylight sells a screen for the kitchen wall. Both reach people who never open the app.

**Why it matters.** [MIT Technology Review](https://www.technologyreview.com/2022/05/10/1051954/chore-apps/)
reported Cozi's own figure that 86% of its users are women. One woman in the article quit in
a week. The app didn't fix "that you're nagging someone else or parenting your partner". An
app that one adult runs gives that adult another job.

**What changes in Cody.** The morning notification carries the whole plan: the events, the
three chores that matter and nothing else. Today it carries the first sentence of the
brief. On Android, add Done next to Start and Later. The second adult gets value on day one
with nothing to set up.

**Risk.** A long notification gets cut. Put events first. iPhones show no buttons there. I
found no way for a web app to put a widget on a phone's home screen, and couldn't confirm
that it is impossible.

### 9. Views stay how you left them

**What they do.** Linear lets you
[change a view for yourself or set it as everyone's default](https://linear.app/docs/display-options).
You also choose which details each row shows. Todoist
[puts a dot on the menu](https://todoist.com/help/articles/4407240443282) when your view
differs from the saved one.

**What changes in Cody.** Days has saved views, counts and filters in reach. Add the dot, a
"Save for both of us" choice, and one menu for what a row shows: area, minutes, person,
last done. This is the honest answer to "maybe a font size, or more filters". The mocks
measured that smaller text adds no rows.

**Risk.** Two people with different views may not see the same list. The dot tells you.

### 10. The house stands still while you're away

**Who got it wrong.** Sweepy sells a vacation mode. A reviewer came back from a week away
to "a sea of red even though no one was home to make a mess of it". Others got locked in
it. Tody can [pause a chore](https://apps.apple.com/us/app/tody/id595339588), one at a time.

**What changes in Cody.** Saving a trip plan asks "Pause the house from June 12 to 19?".
You tick what carries on, such as feeding the cat. Paused days never count as waiting, the
same as a chore out of season today. Everything comes back spread over a week.

**Risk.** One of you may stay home. So it pauses a person or the whole house.

## What to avoid

| Don't | Who did it | What happened |
|---|---|---|
| Rank two adults | [Sweepy's leaderboard](https://sweepy.com/), Tody's monthly race | Children enjoy it in the reviews. A Tody user said it "seemed to keep score - not great for spouses" |
| Turn chores red or tease | Tody's ["5 days overdue"](https://apps.apple.com/us/app/tody/id595339588), Sweepy's ["What's that smell?"](https://apps.apple.com/us/app/sweepy-home-cleaning-schedule/id1498897320) | One Sweepy user called the reminders "a guilt-provoking nuisance" and left |
| Count how long a task has slipped | [Sunsama's numbered circle](https://help.sunsama.com/docs/getting-started/basics/task-basics) | Useful at work. In Cody it is a missed count |
| Make one adult the manager | [Cozi](https://www.technologyreview.com/2022/05/10/1051954/chore-apps/) | One person fills it in and chases the other |
| Rearrange someone's list without asking | Apple's Reminders | "Stop automatically putting them in a stupid category that I don't want" |
| Take away the view people live in | Apple's Calendar in iOS 27, [Cozi's month](https://apps.apple.com/us/app/cozi-family-organizer/id407108860) | "Users should not have to click on another button to see their day in full" |
| Forget the filter | Asana's phone app | "EVERY TIME I open the app, I have to set the filter" |
| Leave out search | Google Tasks | About 20 of its 300 newest reviews ask for it |
| Put AI in front of the basics | Notion | 32 of its 146 newest one and two star reviews mention AI, many as a complaint |
| Spend three lines on a row | Asana, Sweepy, and Cody today | About 5 to 8 tasks on a screen. Cody shows 3 |

Quotes with no link are from the US App Store, read on 23 December 2026. "How I looked"
has the details.

## Which layout

**Days, and I looked for reasons against it.**

**For Days.** Reading by day is what the best of these apps do. Google Calendar on Android
[opens on a list of upcoming events](https://support.google.com/calendar/answer/6110849).
Things' Upcoming and Todoist's Upcoming are day lists with tasks in them. The mocks tested
five questions. Days answers three of them with no tap and the other two with 2.

**Against Days.**

- **The count flatters it.** "32 named" is true, but 17 are in running text. By rows alone
  it shows 7 chores, a line of events and an ask. Things shows 13 separate items. Idea 2
  makes the rest easier to read.
- **A busy evening hides the week.** Idea 1 shortens the evening, and idea 7 keeps the week
  in reach.
- **A long scroll of days annoyed Apple's users.** One wrote: "Why on earth would someone
  want to click on ONE day and get a list of everything happening that week?!" Days opens a
  day in place, which avoids that. The month must do the same.

**Side by side, no on a phone.** I found no app here that puts two people in two half-width
columns on a phone. Apple's column view shows one column and the edge of the next. Skylight
shows one person or everyone. Todoist shows 3 days on a phone and 7 on a computer. On a
computer, side by side is right, and Days already does it there.

**One list, no as the way in.** It suits people who know what to ask for. Linear and Notion
work that way, and new users find Notion hard. The second adult didn't choose this app.

**The Week page, yes, with a new job.** Use it for planning on Sunday, not for checking the
score on a Wednesday. The mountains are lovely, so keep the picture. Drop the caption that
says both halves should match.

**The search box, yes.** The missing one is Google Tasks' most repeated request. Keep it on
List. On Days it would cost a row and answer nothing you ask first.

### What "beautiful" means in rows

Dominic said beautiful, not fast. Reviewers used that word, or one like it, most often for
Things and Sunsama. It came up 6 times in 100 reviews of Things and never in 300 of Todoist.
What Things does:

- A row holds a title and one quiet line. [Empty fields don't show](https://culturedcode.com/things/features/).
- Color has few jobs. In Today it marks an event's time and a deadline.
- Space separates groups. There are no boxes around rows.
- It shows 13 items where Days shows 32. People call that calm.

Linear's March refresh did one thing worth copying. It
[dimmed the navigation so the content stands out](https://linear.app/changelog/2026-03-12-ui-refresh).
For the Pacific Northwest themes, put the art where there is nothing to read: the header, the
empty list, the finished evening. Keep the ground behind the week lines flat.

## The four hard questions

**Housework that slips without guilt.** Tody has the best model, because a chore is due by
how long it has been and not by a date. Cody has that already. Then Tody paints it red. Cody
should keep the model, skip the red, and ask one question on Sunday (idea 3).

**A second adult who didn't choose the app.** The other person must get something before
they give anything. Send the day's plan to them (idea 8). Ask for nothing on the first day.
Keep Cody's own prompts to one at a time.

**Asking without nagging.** A [magazine piece on chore apps](https://decode-mag.com/chore-apps-household-fairness.html)
puts it well: "A task assigned by one person to another feels like a command." A commitment
both accepted "feels like a promise". Cody's "Ask for a hand" works that way. Giving someone
a chore for good doesn't, because they only get told. Make that an ask too. "Whoever gets to
it" (idea 4) needs no ask at all.

**A fair split without a score.** A [study of 10,236 responses](https://pmc.ncbi.nlm.nih.gov/articles/PMC6426245/)
found that feeling treated unfairly predicts how people rate their relationship. So the
useful number is how far you are from your own agreement (idea 5). Show it weekly, in one
place, in words.

## The apps side by side

Named items are what the maker's own phone screen shows. Taps come from help pages and those
screens, and typing counts as none. I didn't run the apps. "Not confirmed" means no source
showed it.

| App | Items on one phone screen | Lines in a row | Taps to add, with a day and a person | Taps to change the view | Events and tasks in one day |
|---|---|---|---|---|---|
| Notion | 14 or more in a list | 1 | Not confirmed | 2 | In Notion Calendar |
| Asana | About 8 in My Tasks | 3 | Not confirmed | Not confirmed | A week view of tasks |
| Linear | 8 projects, or 7 messages | 1, or 2 to 3 | Not confirmed | 1 | No calendar |
| Trello | 4 cards, or 12 in Planner | 2 to 3 | Not confirmed | 1 | Planner beside boards |
| Google Tasks and Calendar | 6 tasks, or 10 in Schedule | 1 to 3 | About 5 for a day. No person | 1, or 2 | Tasks sit among events |
| Samsung Calendar and Reminder | Not confirmed | Not confirmed | Not confirmed | Not confirmed | Reminders sit among events |
| Apple Reminders and Calendar | 5 in Today, 10 in the widget | 2, or 1 | About 4 in a shared list | 2 | Reminders sit among events |
| Todoist | No straight screen published | 2 | 2 to 4 | 3 | Tasks fit around Google events. Calendar layout is paid |
| Things | 13 in Today | 2 | 4 for a day. No person | 2 | Events on top, tasks below |
| Sunsama | 7 | 2 | No second person | Not confirmed | Tasks go on the calendar |
| Cozi | About 6 events and 3 list items | 1 | Not confirmed | Not confirmed | Separate pages |
| Skylight | 8 in a week, 2 in Tasks | 2 | Not confirmed | 1 | Chores and events in one list |
| Tody | 6 in a room | 2 | Not confirmed | 1 | No calendar |
| Sweepy | About 3 | 3 | Not confirmed | 1 | No calendar |
| **Cody today** | 2 on Summary, 3 on Chores | 4 to 6 | About 8 | 1 | On the Calendar page |
| **Days** | 32: 7 chores in rows, 17 in text, 8 events | 1 | 2 | 1 | Events first, then chores |

Cody's rows are measured on the seeded household. The app shots are at 390 by 844, and so are
the mocks.

## The apps one by one

### Notion

A set of pages and databases that you shape yourself. Dominic named it.

- **Screen and rows.** A list shows one line per page, with the rest hidden until you
  [turn a property on](https://www.notion.com/help/views-filters-and-sorts).
- **Views.** One database can be a table, board, calendar or list. Each view keeps its own
  filter and sort. You choose "Save for everyone" or keep it yours. This is the best model of
  views here.
- **Day.** [Notion Calendar](https://www.notion.com/help/use-notion-calendar-with-notion)
  shows any database that has a date.
- **By itself.** Its agents can write and edit pages.
- **Why people leave.** Slow on a phone, AI they didn't ask for, and a steep start. 54 of its
  146 newest low reviews mention bugs or speed.
- **Take.** Saved views, yours or shared. **Leave.** Building your own app before you can use
  it.

### Asana

Work tracking for teams. My Tasks gathers what is yours from every project. Dominic named it.

- **Screen and rows.** My Tasks groups work under headings such as "Due today". A row takes
  three lines: name, project, priority.
- **By itself.** It once moved tasks up as their day came. It
  [dropped that for rules you write](https://asana.com/sv/inside-asana/customize-my-tasks).
- **Views.** [List, board and week](https://asana.com/features/project-management/my-tasks).
- **Why people leave.** The phone app forgets the sort, and billing.
- **Take.** One place for what is mine. **Leave.** Making people write rules. Cody should move
  things up on its own.

### Linear

Issue tracking for software teams, known for its looks. Dominic named it.

- **Screen and rows.** One line per item, grouped, with an icon for state.
- **By itself.** "Focus" [orders your issues](https://linear.app/docs/my-issues) by what you'd
  likely do first: urgent, then blockers, then current work.
- **Views.** Display options decide what each row shows, apart from filters. On a phone you can
  [choose what the bottom bar holds](https://linear.app/changelog/2026-01-22-customize-your-navigation-in-linear-mobile).
- **Why people leave.** On a phone, people miss features and fight the text editor.
- **Take.** An order that thinks, and row details you pick. **Leave.** Keyboard shortcuts as
  the way in.

### Trello

Boards of cards that you move from list to list. Dominic named it.

- **Screen and rows.** A phone fits about four cards.
- **Adding.** A new [Inbox](https://support.atlassian.com/trello/docs/trello-inbox/) takes
  anything from email, Slack or Siri, to sort later.
- **Day.** [Planner](https://support.atlassian.com/trello/docs/trello-planner/) puts a calendar
  next to the board. Free plans get a [view-only one](https://trello.com/pricing).
- **Why people leave.** Lost edits between devices, sign-in trouble, and changes they didn't
  want. One reviewer gave one star because Quick Add can't be turned off.
- **Take.** Capture now, sort later. Tell Cody does this better. **Leave.** Boards on a phone.

### Google Tasks and Google Calendar

A plain task list, and the calendar most people have. Dominic named them.

- **Screen and rows.** Schedule lists days, with events as colored blocks and tasks among them
  with a tick.
- **Adding.** A task needs a date to
  [show on the calendar](https://support.google.com/calendar/answer/9901136).
- **By itself.** It gathers undone tasks from the last year under "Pending tasks".
- **Two people.** You [can't share a task list](https://www.androidauthority.com/google-tasks-bad-to-do-list-app-still-use-why-3712518/).
  Tasks can be [assigned only from Chat or Docs](https://support.google.com/tasks/answer/11549608).
- **Why people leave.** No search in the phone app. Repeats run on fixed dates, so a chore done
  late comes back too soon.
- **Take.** "Pending" as a word, and tasks among events. **Leave.** Big colored blocks, which
  fit ten items where one-line rows would fit twice that.

### Samsung Calendar and Reminder

The apps on a Galaxy phone. Dominic named them. This is my thinnest section.

- **Adding.** You can [type an event at the bottom of the calendar](https://www.samsung.com/uk/support/mobile-devices/how-to-add-and-manage-events-using-the-calendar-app-on-your-samsung-galaxy-phone/)
  without opening a form.
- **Day.** You can [tick off a reminder inside the calendar](https://sammyguru.com/one-ui-8-5-adds-practical-upgrades-to-samsung-calendar-reminder/)
  and hide what is past.
- **Next.** Test builds of One UI 9.5 have a
  [cleaner month and search within thumb's reach](https://www.androidauthority.com/samsung-one-ui-9-5-calendar-health-app-changes-3732266/).
- **Not confirmed.** Row counts, taps, how well Reminder shares, and why people leave.
- **Take.** Adding from the day you're looking at.

### Apple Reminders and Calendar

The apps on an iPhone. Dominic named them.

- **Screen and rows.** Today groups reminders under Morning, Afternoon and Tonight. A shared
  list can show each person as a group.
- **Adding.** Type a sentence, and iOS 27 fills in the date and time. That needs an
  [iPhone 15 Pro or later](https://www.macrumors.com/guide/ios-27-calendar-reminders/).
- **Two people.** Share a list, then [assign a reminder](https://support.apple.com/en-sg/105124).
- **Day.** Reminders [appear in Calendar](https://support.apple.com/en-us/102484), and you can
  tick them there.
- **Why people leave.** The new calendar views, and lists that sort themselves into sections.
- **Take.** Groups by person, and the month over the day. **Leave.** Changing someone's list
  for them.

### Todoist

A to-do list for one person or a few. Added because it is the best at typing a task once.

- **Screen and rows.** Today lists what is due, with late tasks in a section on top and one
  button to [reschedule them all](https://www.todoist.com/help/articles/plan-your-day-with-the-today-view-UVUXaiSs).
- **Adding.** One line holds the date, the repeat and the person.
  [Ramble](https://www.todoist.com/help/articles/dictate-to-add-tasks-with-ramble-P1Raq7vVF)
  turns speech into tasks while you talk, and "Actually, I meant" fixes one.
- **Views.** List, board, table and calendar. A dot shows an unsaved change.
- **Why people leave.** Price, a new phone design, and calendars that only sync from Google or
  Outlook.
- **Take.** The Add line. For Tell Cody, showing each item while you talk would feel better than
  a minute's wait. It would also cost more per use. **Leave.** Ending each day at zero, which
  suits an inbox and not a house.

### Things

A personal to-do app for Apple devices. Added because its reviewers call it beautiful more than any other here.

- **Screen and rows.** Events in small type on top, then to-dos, then This Evening.
- **Adding.** Tap the plus, or [drag it to the day you mean](https://culturedcode.com/things/features/).
- **Repeats.** [After completion, or on fixed days](https://culturedcode.com/things/support/articles/2803564/).
  Cody has both.
- **By itself.** Very little. This month it let AI apps
  [add and edit to-dos](https://culturedcode.com/things/blog/).
- **Why people leave.** No sharing and no Windows or web version. You can't tick a repeating
  to-do early.
- **Take.** The row, the day header, and the calm. **Leave.** One person per app.

### Sunsama

A day planner that asks you to plan each morning. Added because it is the best at saying "that
is too much".

- **Screen and rows.** A phone shows one day: seven rows and a bar of planned hours.
- **By itself.** A new [planning agent](https://help.sunsama.com/docs/daily-planning) drafts
  your day in 2 to 4 minutes. It lists every "judgement call" so you can undo one.
- **Slipping.** Tasks move to tomorrow, then to the archive.
- **Why people leave.** [$22 a month](https://www.sunsama.com/pricing), and a weak phone app.
- **Take.** The day's total, the archive, and showing the calls it wasn't sure of. **Leave.** A
  daily ritual. The Sunday reset once a week is enough for a house.

### Cozi

A shared family calendar with lists. Added because it is the family app with the most ratings
here, about 406,000.

- **Screen and rows.** The home page shows today's and tomorrow's events, with dots for who.
- **By itself.** Reminders for each person, and agenda emails.
- **Two people.** One shared account and one password.
- **Why people leave.** The free calendar now shows
  [30 days](https://apps.apple.com/us/app/cozi-family-organizer/id407108860). It has ads. A
  designer who reviewed it wrote that a daily app "needs to be a beautiful experience".
- **Take.** The agenda that comes to you. **Leave.** One account, because Cody needs to know who
  did what.

### Skylight

A calendar screen for the kitchen wall, with a phone app. Added because it reaches people who
won't open an app.

- **Screen and rows.** Colored blocks with each person's face. Tasks show one person or everyone.
- **Chores.** [Routines](https://skylight.zendesk.com/hc/en-us/articles/44738601403931) belong
  to a part of the day, and evening ones stay hidden until 6 p.m. Chores have no time.
- **By itself.** Turns a photo or an email into events, on the paid plan.
- **Why people leave.** Paid features that used to be free, and glitches after updates.
  [One review of owner comments](https://remindher.app/skylight-calendar-review/) counts both.
  A rival app wrote it.
- **Take.** Up for grabs, and hiding what can't be done yet. The open issue
  [Kitchen wall display](https://github.com/dnorris823/Cody/issues/53) could cover the rest.
  **Leave.** Stars.

### Tody

A cleaning app that tracks how long it has been since each job. Added because its idea of "due"
is Cody's.

- **Screen and rows.** Rooms as tiles, then chores with a bar that fills from green to red.
- **By itself.** It [rotates chores and keeps today's list short](https://todyapp.com/).
- **Two people.** Sync and FairShare are paid.
- **Why people leave.** The price of sharing, and due dates that are hard to move. A user of the
  team part disliked the score.
- **Take.** Turns, and an agreed split. **Leave.** Dusty, the mascot who gloats when you slip.

### Sweepy

A cleaning app that makes a daily list and gives points. Added because it is the only one that
fits chores to the time you have.

- **Screen and rows.** Cards of three lines with a colored bar. About three fit.
- **By itself.** A daily list from how much you want to clean that day.
- **Two people.** A shared workload and a leaderboard.
- **Why people leave.** Sharing is paid, sync is unreliable, and vacation mode fails.
- **Take.** A time for each weekday. **Leave.** The leaderboard, the streak and the coins. Cody
  has decided against the streak already.

### Left out

- **TickTick, Microsoft To Do.** They overlap with Todoist.
- **Structured.** Its strength is a day drawn hour by hour, and chores have no hour.
- **Fantastical.** Its best idea, typing an event, needs a calendar that Cody can write to.
- **Maple.** Its up-for-grabs idea is in Skylight. I couldn't find it in the US App Store.
- **Fair Play, OurHome, Nipto.** Fair Play is a card deck. I left the other two for apps with
  more current evidence.

## The four open questions in the mocks

The README on `redesign` asks Dominic four things. This is what the research says.

1. **How late should show.** "Since Mon" on your own row is fine, because it states a fact. Drop
   the number from the "Late" view, and call it "Waiting". Never show the other person's.
2. **Plan tasks in the evening list.** Yes, on their due day. Things, Todoist and Asana all bring
   a project's tasks into Today.
3. **Now means due by tonight.** Yes. Todoist's Today works the same way.
4. **The line about evening the split.** Drop it from the page. Offer it in the Sunday reset.

## Choices only Dominic can make

1. **What fair means for the two of you.** Half and half, or a split you both agree on? Idea 5 and
   the Week page depend on it, and it takes both of you to answer.
2. **Whether some chores take turns.** Today each chore has one owner. Turns fit the research. A
   single owner means nobody asks "whose job is that?".
3. **Whether Cody may take a slipping chore off the nightly list.** It would then ask about it on
   Sunday. The other way is to leave it there until someone does it.

## How I looked

- **Cody.** I ran today's app and both mock drafts on the invented household from
  `docs/redesign/measure`. I counted Days' names again on the second draft: 24 chores and 8 events.
- **The apps.** I read help pages, release notes and the makers' own App Store screens. I had no
  accounts, so I didn't use the apps. Screens from makers show tidy sample data.
- **Reviews.** I read the newest US App Store reviews that Apple's feed gives, up to 300 for each
  app and 3,513 in all. New reviews lean angry after an update, so the counts show what people
  complain about and not how good an app is. Theme counts are keyword matches.
- **Gaps.** Samsung has no feed like that. Searches found no Reddit threads I could check, so I cite
  none. I found no study that tested whether a chore app makes a split feel fairer.
- **Screens.** The makers' images aren't in this repository.
