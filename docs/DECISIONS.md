# Decisions

Decisions made in this repository since the plan was written.

The plan holds its own decision record, D1 to D7, and its own open items, O1 to
O3. Those live in [PLAN.md](PLAN.md) and stay there. Do not copy them here, and
do not renumber them. Cite them by identifier.

This file is for decisions the plan does not cover, such as repository layout,
language and library choices, and anything settled while building. When a
decision here changes the plan, edit the plan too.

## Template

```
## YYYY-MM-DD Short title

Decision: what we chose.
Reason: why we chose it.
```

State the decision and the reason for it. Do not record the alternatives that
were passed over.

## 2027-01-01 The chat does the rest, and never spends more

Decision: the chat also keeps dinners, stores, tags, perks, settings, usual evenings, a person's own brief and
what Cody made. It goes through the Sunday reset and saves it. It has no tool for the monthly limit, the chat's
model, the thinking level or a brief's model. Changing when Cody asks first, and changing a setting for the
whole family, always ask first.
The buttons with a spark for steps, dinners, plans and perks follow "What a Cody button shows".
Reason: Dominic doesn't want to leave the chat to finish something by hand. Money is the one thing he keeps for
a person. A reset in the chat is kept like any chat, and the page still keeps nothing, so Cody says that before
it starts.

## 2027-01-01 The chat changes chores, plans and pauses

Decision: the chat has a tool for each thing that a person does by hand on a chore's page, on Areas, on Plans
and when the house is paused. The tools call the same functions as the pages. Removing something, and closing a
plan, asks first unless the person turned that off.
Reason: it is the first step of "Everything works by hand and in the chat". Chores and plans come first because
people change those most.

## 2027-01-01 Photos in notes live in the database

Decision: a note holds up to six photos, as bytes in the database, so the encrypted backup has them. Cody's AI
sees one only after its owner taps "Read it" or asks in the chat. A chat's files still go after 30 days. A note's
photos stay as long as the note, and 30 days after somebody removes them.
Reason: a photo of a label or a school letter is a note too, and losing it with the PC would lose the note. The
never-store guard can't read a picture, so the guide says not to photograph a password or a card. The words
that Cody reads in one do pass the guard.

## 2027-01-01 Notes come back without a notification

Decision: a note comes back on Today and in the morning brief on a day its owner picks, and no notification
says so. "I got interrupted" keeps a person's place at the top of their own Today. On weekends Today shows the
ideas they parked, one at a time. A note nobody touched for 60 days leaves the main list, and the search
still finds it. An idea reaches the shared reset only when its owner taps, and only its name goes.
Reason: a note nobody sees again is lost, and one more notification is easy to swipe away. Only "where you
were" comes before tonight's chores, because the rest can wait until the list is read.

## 2027-01-01 Everything works by hand and in the chat

Decision: each major feature works by hand on its own page, with labeled buttons where Cody can help. The
chat can do the same things. A card in the chat finishes the job in the chat. Notes is the first page built this
way. The older gaps close one area at a time, chores and plans first. The one thing the chat can't do is
spend more: it can't raise the monthly limit or pick a pricier model.
Reason: Dominic asked for it as a main principle. Somebody in the chat should never have to stop, open
another page and start over.

## 2027-01-01 Cody suggests what is in a note, and private things always wait

Decision: once a note is saved, Cody labels it and finds the tasks, groceries and separate thoughts in it. By a
setting they wait for a tap (the default), are made at once, or nothing happens until somebody taps Sort.
On every setting, a find that looks private or names somebody here waits. The words a person typed are
saved first and never change.
Reason: a loose thought is easy to write and hard to sort. But notes are private and the lists aren't, so a
birthday present could end up on the list its owner reads. The model can miss one, so code looks for
the names too.

## 2027-01-01 Each person picks when the chat asks first

Decision: three choices. Cody makes a change with Undo, and asks before a removal, before it shares a private
note and when one answer makes more than three changes. Or it always asks, or it never does. The first
is the default. What waits is on a card in the chat, and the chat says what came of it. This replaces the
plan in [Per-person permissions](https://github.com/dnorris823/Cody/issues/30) for one setting for each tool.
Reason: Dominic asked for all three. Sharing is on the list because undo can't make somebody forget what they
read. Code around the tools decides this and not the model, so a model that forgets to ask can't skip it.

## 2027-01-01 A person's own notes are private

Decision: Notes opens with each person's own notes. A new one is private to its writer, who can share it
with a tap. What Cody knows is a second tab and stays shared. A private note isn't in anybody else's
page, history, undo, chat or brief, and the queries enforce it. Cody reads one only when it works for its
writer. This does for notes what [Owner-only private items](https://github.com/dnorris823/Cody/issues/45)
asks for. Chores have no private ones.
Reason: Cody is turning into a place for one person's loose thoughts as much as for the house. Nobody
writes those down where somebody else reads along.

## 2026-12-30 Screenshots with feedback stay at home

Decision: feedback can have screenshots, and so can feedback written in the chat. The picture is a
file beside the live database. The issue says its name and that it isn't public. It is deleted once
the issue is closed, and no backup has it.
Reason: a screenshot of Cody shows names, chores and the calendar, and nobody can check a picture the
way the server checks text. Whoever works on the issue has the computer it is on.

## 2026-12-30 A chore for several people is a copy for each

Decision: when several people do a chore, each has a row of their own, tied by `shared_id`. Each
ticks their own. What the chore is, such as its name, days, steps and description, changes for all of
them in one change with one undo. A tick, "Not tonight" and another day stay with one person. A chore
that waits for it waits for every copy.
Reason: Dominic chose that each person ticks their own. With a row each, tonight's list, points,
turns, the nudge and undo work as they do for any chore. One row with many ticks would need a rule of
its own in each of those.

## 2026-12-30 Feedback from the app becomes public issues

Decision: every page has a Feedback tab on its right edge. Cody turns what somebody says into one
issue for each wish, in one run with no tools. The person reads and changes the exact text, and only
what they approve goes to this repository, at once, with the label `feedback`. The server refuses a
text with a family name, the town, an email address or a phone number. An issue never says who wrote
it. The words somebody typed are never stored. The writer gets one notification, when their issue is
closed as completed and the server has started since then.
Reason: Dominic wants to find the requests from T3 and Claude Code, where the other issues are. This
repository is public, so a person has to see what the world will see. A filter misses things that
only the family knows are private.

The key is a fine-grained token that can only touch the issues of this repository. It is in
`app/.env`, outside the database and the backups.

## 2026-12-30 Each person picks their own app icon

Decision: the orange C is gone. A checklist is the default, and the Themes page has five others. The
addresses a phone asks for, such as `/manifest.webmanifest` and `/apple-touch-icon.png`, stay the
same, and `server/icons.ts` answers each with the icon of whoever asks.
Reason: Dominic picked the checklist and asked for a choice in the app. A phone that has Cody already
only sees a new icon when the address it knows gives another one.

## 2026-12-30 A theme that is just a list

Decision: "Just a list" is a fourth theme, with no picture, no texture and no motion. It is also the
first theme that changes what is on a page. Its Today has a box and a name for each chore, and the
rest of Today is under "Everything else". Nothing celebrates. `bare` in the theme registry says so,
and a component asks for that and never for the theme's name. Rainier stays the default.
Reason: somebody in the family doesn't like the themes and wants a list with checkboxes. New colors
on the same page would still be the same page. Nothing is taken away, so a person can go back.

## 2026-12-30 On a computer, every page is in view in the menu

Decision: the links in the menu share the height of the window, from 24 to 40 px each. A window that
is 680 px high shows all twenty. A low window between 900 and 1139 px wide gets a menu 140 px wide with
the names beside the pictures, because names under them need 1160 px of height. The days on Today are
as wide as the sheets above and below them.
Reason: at 950 px high, which is a browser on a common screen, Themes, Settings and Perks were below
the edge, and nothing said so.

## 2026-12-26 Rain, snow and wind are worked out once, for every place that says them

Decision: `shared/skyWords.ts` has every sentence about rain, snow and wind. The line under the date
on Today, the Weather page, the brief and the chat start from the same hours and the same spells. The
line adds when it falls and how much, then the wind once `isWindy` counts it as wind. It adds nothing
on a dry, calm day. It also adds nothing when only a trace is to come, or when the forecast is more
than two hours old. From a 30% chance on it gives the chance. An amount counts the whole of the hour
that is running. Rain and melted snow are apart: seven inches of snow are one inch of water, as
Open-Meteo counts.
Reason: Dominic asked for the headline on Today. Two places that count for themselves would disagree
one day. The line has no room for the age of a forecast, so it stops sooner than the page.

## 2026-12-26 Fifteen minutes only where they are real

Decision: "Next hours" shows rain and snow in steps of 15 minutes. Where Open-Meteo has only hours,
it cuts each hour into four that are the same. Cody sees that and leaves the choice out. Wind goes by
the hour everywhere.
Reason: a finer step than the data is made up. For wind, Open-Meteo draws a smooth line between the
hours, and nobody can tell that from real steps. I checked both on December 26 in ten cities.

## 2026-12-26 One card and one chart for rain, snow and wind

Decision: the card has a choice of what and a choice of how far, over one chart. It opens with
whatever comes first. The seven days keep the chance and lost the inches. The card of the sun and the
moon lost its rain totals. An arrow flies with the wind, and the words say where the wind comes from.
Directions are averaged as angles. Under 4 mph it is calm, with no direction.
Reason: three charts that work differently would make the page long. Each number has one place now.

## 2026-12-26 Rain so far comes from a model, and normal comes from the same one

Decision: the totals since October 1 come from ERA5, through Open-Meteo. ERA5 is about six days late,
so Open-Meteo's forecast fills in the last days. "Normal" is the average of 1991 to 2020 in ERA5, with
seven days on each side of each day. Cody asks for the thirty years at most once a month while
somebody looks each day, for the season twice a day and for the last days once an hour. Nothing is
asked until somebody opens "So far". An answer still goes a day after somebody last asked about its
place, and at once when a device leaves. The page calls all of it an estimate.
Reason: ERA5 can be too wet or too dry for one town, by the same amount in the total and in the
normal. So the comparison holds. No service hears about the town that didn't already.

## 2026-12-26 The radar comes from the National Weather Service, through Cody

Decision: `server/radar.ts` asks `opengeo.ncep.noaa.gov` for pictures of base reflectivity. It needs no
key and no account, and it says that it has no fees and no access constraints. The National Weather
Service says that its information is in the public domain and free for any lawful use, as long as
nobody claims it or changes it and calls it official. Cody credits it, changes no picture and draws its
own map under it. The service gets a square ten degrees wide on a grid with steps of four degrees, the
time of a picture and the name `weather-client`. So every town within some 200 miles sends the same
request. It never sees a phone.

A picture's address on Cody is a random name. The dot comes in whole percents of the picture, which is
about five miles, and the page has the name of the town already. Each answer has a limit on its size
and must be a PNG picture of the size Cody asked for. At most 30 MB stay in memory.
`server/outlines.json.br` has the coast, borders and lakes from Natural Earth, which is in the public
domain. Outside the United States the page says that there is no radar.
Reason: a map service that sends tiles would learn from each phone which town it looks at.

## 2026-12-26 Snow rings a phone once, when it will freeze too

Decision: "Tell me about snow" is on for the first person and off for everybody else. It needs half an
inch and a temperature under 32 °F in the same day or night, from six to six. It comes at about 6 PM
the evening before. If the forecast changes, it can come the same day, from 7 AM to 9 PM. `snow_alerts`
keeps the times of the snow each person heard about, so a restart changes nothing. Snow within 12 hours
of those times is the same snow. The message never names the town. A device's own place changes nothing.
Reason: Dominic asked for "when there is snow expected and the temp will drop below freezing". Under
half an inch is a few flakes. A forecast moves by hours, and each move would ring again.

## 2026-12-26 A name changes where it stands

Decision: the title of a page or a sheet about one thing is also how to rename it. A tap on the
name or on the pencil beside it opens a field in the same place. Enter or leaving the field saves.
Escape puts the old name back. The page then says "Renamed." with Undo. The name fields in the forms
for something that exists are gone. A form for something new keeps its name field.

- It covers chores, tasks, plans, areas, notes, dinners, templates, tags, saved views, stores and
  perks.
- There is no pencil on the Minimum tag, a closed plan or an event from Google.
- A grocery item keeps its own editor, because that one works offline. A chat keeps Rename in its
  menu, because chats have no history and no undo.
- The history has the old and the new name for each. A sensitive note stays unnamed there.
- Two areas can't have the same name. Capital letters don't count. Before, the server gave an error
  that didn't say why.

Reason: Dominic asked on December 26 to be able to rename things. Most of it worked already, and
nobody could find it. They picked "tap the title".

## 2026-12-26 Four themes go, and themes stop changing the layout

Decision: Black Mesa, Black Mesa v2, Jet Age and Jet Age v2 retire. Rainier, Orcas Island and
Bainbridge stay as they were. A setting saved with a retired theme stays in the database as it
is, and shows Rainier. The four ids are never used again. The git tag `before-theme-removal`
has the last Cody with all seven.

What only those four used went with them:

- A theme can't bring its own frame, pages, chore row or chat panel, and has no switches of its
  own.
- A theme can't bring its own celebration. It is confetti in the theme's colors.
- Every theme has all the touches in `app/src/themes/touches.ts`, so no component handles a
  theme without one.
- `GET /completions/week` is gone. `GET /summary` has the plans and the tasks nobody has, and no
  longer the minimum evening's count or the latest changes.

Reason: Dominic said on December 26 that these themes hold back new features and make them take
longer. Two of them drew their own first page, chore row and chat, so each new feature had to be
built up to three times. The other two had about 230 kB of CSS that every new page had to be
checked against. The three that stay share one set of code.

## 2026-12-26 A brief is text with cards in it, and code fills the cards

Decision: the model writes headings, bold, lists and paragraphs, and places a card with a marker
such as `[[weather]]` on a line of its own. The server reads that into blocks. Code fills each card
from the app's own data. A marker counts only for a part that is on. Anything else becomes plain
text or drops out, and the page has no links from the model's words. A part that is on and wasn't
placed goes at the end. Everybody gets this from their next brief. "Plain text" gives the briefs from
before, with the same words to the model.
Reason: Dominic chose the look on December 26, and that the prompt decides the order. The model can
get a number wrong, and it reads text from the web. So it may pick a place and never fill it.

## 2026-12-26 Every prompt gets the words about the cards

Decision: after any prompt come two lines that say how to format and which cards there are. The page
shows them under the prompt, with the reason. "Plain text" adds nothing. This changes "Cody adds no
hidden words" from earlier this day: the words are there, and they aren't hidden.
Reason: without them no prompt could place a card, and prompts from before would have none.

## 2026-12-26 A brief is saved as it was

Decision: `briefs.blocks` has the text and what each card said. `body` has the same in plain text,
for the search and for the version before this one. The newest brief that still describes now is
live: its cards are the app's own parts. An older one and a sample only show. Their cards have
other names and their date, and the weather is the forecast from then.
Reason: an evening from last week must never look like tonight. A brief that changed later would
not be the one somebody read.

## 2026-12-26 Briefs are read on their own page

Decision: `/brief` opens on the newest brief. Its settings moved to `/brief/settings`, each brief has
its address at `/brief/:id`, and `/brief/all` has all of them by month with a search. The
notification leads to the brief it is about. The chat keeps one line. Every query has the person in
it, and somebody else's brief gives the same answer as one that never was. What somebody searches
for comes in the body of the request. It supersedes the briefs at the top of the chat.
Reason: Dominic asked to read them there, and chose that it opens on the brief.

## 2026-12-26 No limit means more room, and a cut brief stays

Decision: "No limit" adds no words about length. With it, and with a person's own prompt that has no
length picked, the answer gets 16,000 tokens more than before. The answer is a stream. A brief that
still runs out is kept up to its last whole paragraph, and says that it stops there. The page shows
the price as a range.
Reason: a cut brief was thrown away, though its tokens were paid for.

## 2026-12-26 Ideas and something fun are a small run of their own

Decision: one call with no tools writes the ideas, and the fact, word or joke, before the brief. It
gets the date, the weather in words, the free hours and what somebody likes. It never gets an event,
a name, the town or the timezone. Code drops an idea that names the family's town or a place on the
Weather page, and one that says something about children being safe. This day in history is a search
with only the day in it, once a day for the whole house. All of them start off.
Reason: a run that doesn't know where home is can't name a place near it. The parts are there
whatever somebody's own prompt says. Two people need one answer about a day in history.

## 2026-12-26 A closer look at a topic is a search for each

Decision: with "A paragraph and up to 3 links for each", every topic has a request of its own, with
two searches at most. The rule from the topics run holds: the topic and the date, and nothing else.
It costs about 2.2 cents for each topic, from Anthropic's price list on this day.
Reason: in one request the text and the links of several topics mix.

## 2026-12-26 A person's own prompt is the whole prompt of their brief

Decision: on the page "Your brief" a person can write the whole system prompt. Cody adds no hidden
words to it. If they also pick a length or a voice, the page shows the lines that come after it.
Cody's own instructions stay the default, and the database holds null for them.
Reason: Dominic chose this on December 26, after hearing that a bad edit could make Cody invent
events. The page says so too. With null and not a copy, a later change to Cody's instructions
reaches everybody who didn't write their own.

> **Changed later the same day.** Two lines about the cards come after every prompt, and the page
> shows them. See "Every prompt gets the words about the cards".

## 2026-12-26 What keeps a brief safe is in code

Decision: the model that writes a brief has no tools and gets no sensitive note, no food to avoid
and no place. No fact names who did or left something. The weekly brief now lists what waits for
that person and for nobody, and no longer what waits for somebody else. A part that is off is
never read. The finished brief goes through the never-store guard. With a person's own prompt,
code drops a sentence that promises that a food is safe.
Reason: a prompt that anybody can rewrite can't hold a rule. With a name beside each waiting
chore, one line in a prompt could count them by person. That changed the weekly brief for everyone.

## 2026-12-26 Topics from the web are a run of their own

Decision: a run with web search and no other tool gets the topics and the date, and nothing else.
It uses Haiku 5.5, one search for each topic and five topics at most. The run that writes the brief
gets its text. Code lists the pages under the brief from the search results, and takes every
address out of the model's text. The tool is called directly, so it brings no code execution. If
the search fails, the brief still comes and says so. It is off until somebody turns it on.
Reason: a page that tries to steer Cody reaches a run with no family data, and a search can't leak
what it never had. Each search costs $0.01, from Anthropic's price list on this day, and the model
reads about 8,000 tokens for each. On Haiku that comes to about 1 cent for each topic.

## 2026-12-26 A brief's notification says only that it is ready

Decision: no words from a brief are in its notification. This is for everybody and both briefs,
and there is no setting. It supersedes the first sentence in the notification, from 2026-12-05.
Reason: Dominic chose this. A lock screen shows a notification to whoever looks at the phone.

## 2026-12-26 Briefs have a page, and Settings keeps what the family starts with

Decision: each person's own mode, times and days are on "Your brief". Settings links there. Under
"For the family", Settings still has the family's mode and time for each brief. A person who set
nothing follows those. Somebody who picks a new day never gets the brief of a day that had passed.
"Try it" writes 10 samples a day at most. They are apart from the 5 briefs, and nothing keeps them
but their cost.
Reason: the family's start and one person's choice are two different things, and each has one place.

## 2026-12-26 What somebody chose about their brief is theirs

Decision: one route gives a person their own prompt, topics and choices, and none gives them to
anybody else. The history says that they changed how their brief works and never how. Only they
can undo it. A draft stays in the browser until they save it. Thinking goes up to High.
Reason: Dominic asked for the page to be private. The history needs the old choices for undo, so
it keeps them in the database and hands them to nobody. A brief says what it was given, so more
thinking than High costs money and changes little.

## 2026-12-25 The weather can follow one device, and Cody keeps no trail

Decision: "Use this device's location" gives one phone or computer the weather of where it is.
Everybody else keeps the family's town, and nobody else sees the place. It works without a town.
The browser keeps only the latest place, rounded to 0.02 degrees. It sends that in the body of each
request for the weather and with a chat message. The server writes it nowhere. It holds the answers
of the weather services in memory, for 24 places at most and for a day at most. The browser tells
it to drop them when the device moves or somebody turns it off. If that message doesn't arrive,
they stay until then, with nothing that says whose they are.
Reason: Dominic chose this on December 25, with only the latest place kept. The database goes into
nightly backups, so one row that changes would still be a trail. Because each request brings the
place, there is no list of devices to guard, and a restart loses nothing.

## 2026-12-25 What follows the device, and what stays at home

Decision: the weather by the date, the picture, the seven days, the Weather page and its warnings,
and the chat follow the device. The hint for outdoor chores and the morning brief stay with the
family's town. The mountains and tide stations stay as picked. The chat gets the name of the
device's town only when the person asks where the weather is for. It never gets the headline of a
warning there, because that names a town. The Weather page uses the timezone of the place. The
seven days on Today keep the family's dates.
Reason: the chores are at home, and a brief is saved. A chat is saved too.

## 2026-12-25 When Cody looks where a device is

Decision: Cody looks when it opens, when it comes back after 10 minutes or more, and every 15
minutes while it is open. The browser asks for permission only after a tap. When it would ask
again by itself, Cody says so and waits for a tap. When a look fails, the last place counts for a
day, and after an hour everything says when the device was there. Without a last place, or when
the permission is gone, the family's town counts. The page says why, with what to do.
Reason: a web app can't look while it is closed. An old place that looks new would be wrong
weather, and a page that asks for permission by itself gets a no.

## 2026-12-25 The nearest town comes from a list in the app

Decision: `server/towns.tsv.br` has 45,000 towns from GeoNames in 360 KB: those in the United
States with 1,000 people and those elsewhere with 15,000. `npm run towns` makes it. A town farther
away than 25 miles doesn't count, and then the page says "Near this device". Only the server reads
the file.
Reason: a service that turns a place into a name would learn where the device is. GeoNames asks
for a credit, and the setting has it.

## 2026-12-25 Dinner: Cody suggests, people approve

Decision: Cody plans three or four dinners a week and leaves the other evenings open. It uses the
family's own dinners, the calendar, how full an evening is and what they had lately. Somebody
approves before anything is saved. Then the page asks once what is in the kitchen, and the rest
goes on the grocery list. A dinner is a name, the main ingredients, minutes, how easy it is and
maybe a link. The server never opens the link.
Reason: Dominic chose this on December 25. Deciding what to make and being too tired to cook are
what goes wrong now. The findings behind it are in [food/research.md](food/research.md).

## 2026-12-25 A dinner nobody made is not late

Decision: Cody never asks if a dinner was made, never says that one was missed, and counts none.
"Too tired?" on Today swaps tonight's dinner for an easy one, leftovers or takeout in one tap. What
was planned moves to the next open evening, one without something at dinnertime if there is one.
No page and no brief says who cooked or planned.
Reason: plans fail on time and tiredness. Something that nags about it gets switched off.

## 2026-12-25 What Cody may say about food

Decision: a family writes the foods it avoids in its own words. They stay in the database and go
to the model with every suggestion. The history says only that they changed. Cody never says that
a food is safe for an allergy. `cleanWhy` and `cleanCareful` in `shared/meals.ts` drop such a
promise, and the page says to check the label. Cody may say how to cut food that small children
can choke on. A reason never names a person or says how full somebody's evening is. The model gets
the room in an evening as one word for the whole house.
Reason: a wrong word about an allergy does harm, so code checks it and not only the prompt.

## 2026-12-25 One undo for a whole Sunday reset

Decision: the line "Planned the week of" in the history has an undo now. It takes back every
change of that reset that nobody undid or changed since. Each change keeps its own undo as well.
Reason: dinners made a reset longer. Taking back ten changes one by one is no undo.

## 2026-12-25 The grocery list works with no signal

Decision: a phone keeps the grocery list and every change to it, and sends the changes when it
can. Each change says one thing about one item and has a random key, so the server does it once
however often it comes. The phone and the server run the same code, `applyOp` in
`shared/groceries.ts`. When two people did opposite things, the item stays on the list. A removal
counts only when nobody changed the item since that phone last saw it.
Reason: a store has bad signal. Something extra on the list is a small thing. Something missing
is a second trip.

## 2026-12-25 The service worker keeps the app's own files

Decision: `public/sw.js` keeps the page and the files in `/assets/`, and opens them when the
server doesn't answer within 3 seconds. It never keeps an answer from `/api`. The browser also
keeps the names of the people in the family, so the page knows who is using it. This replaces
the rule that the service worker keeps nothing.
Reason: a phone drops a page it isn't showing. Without this the grocery list was gone when
somebody opened Cody again in the store. The old rule was there so nobody sees old chores, and
that still holds: the other pages say that Cody isn't reachable.

## 2026-12-25 What the grocery list never does

Decision: nothing goes on the list by itself. "Running low?" offers what the family buys about
that often, once they bought it on three days. Two changes to one item that both ask for more
join into one line. No page says who added or bought something, and the tables don't hold it.
Only the history does, where a trip is one line with one undo. There is no link to a store or a
delivery service, because the family shops in the store.
Reason: Dominic chose this on December 25. The findings behind it are in
[food/research.md](food/research.md).

## 2026-12-25 A weather page, where the picture is the forecast

Decision: `/weather` has the weather now, the hours and seven days ahead, official warnings, air
quality, mountains and tides for up to six places, and the sun, the moon and rain totals. In
Rainier, Orcas Island and Bainbridge the scene shows the hour somebody drags to, whatever hour or
weather they picked for their pictures. The other themes have the same page without a scene.
Reason: Dominic chose all of it on issue 240. On this page the picture is information, so it has
to show the forecast. Everywhere else a person's pick stays.

## 2026-12-25 Three services for the weather page, and what each may know

Decision: Open-Meteo gives the forecast, the air quality from Copernicus, and the freezing level.
The National Weather Service gives warnings. NOAA gives tides. Only the server asks. Each gets a
place rounded to 0.02 degrees and the client name `weather-client`. The National Weather Service
suggests a contact address in that name, and Cody gives none. The nearest tide station is worked
out here from NOAA's whole list, so NOAA never gets the town. `weather_places` holds the places,
and each change is a line in the history. The forecasts themselves are never stored, but for the
one line in a morning brief.
Reason: all of them are free and need no key, so no account and no secret goes with a request.
Their terms ask for a credit or for unchanged words, and the foot of the page has the credits.

## 2026-12-25 Today's weather is what is still to come

Decision: today's row, the mark on Today, the brief and the chat count only the hours that are
left. The row on the weather page is called "Rest of today". When no rain is in the forecast but
the chance is 30% or more, the sentence says "Probably dry" and gives the chance.
Reason: Open-Meteo's day is the whole day. A morning's drizzle stood beside "Dry for the rest of
the day" and looked like a mistake.

## 2026-12-25 The weather in other places, and what it never does

Decision: the seven days on Today have a mark, the high and the low, in every theme. The morning
brief ends with one line that code writes, with the time of the forecast. The card of a chore
tagged Outside, Outdoor or Outdoors names the driest day over the buttons that move it. The chat
has the tool `read_weather`. It gives no coordinates, and the names of the town and the places
only when the model asks for them. Cody never moves a chore because of the weather.
Reason: a line from code is always there, costs nothing and can't be wrong about the forecast. It
has a time because a brief is read all day. The brief leaves out official warnings, because a
stored warning would still be there after it ended.

## 2026-12-25 Old weather disappears, and an unknown warning is said out loud

Decision: each part of the page can fail alone. The weather now counts for 90 minutes, a forecast
for six hours, and a check for warnings for 15 minutes. After that the number goes away, also on
a page that stays open. A warning goes away when it ends. "No warnings" shows only after a check
that worked. A failed check says that there may be one, and links to weather.gov.
Reason: an old number looks the same as a new one. A missing warning looks the same as no
warning, and that one could hurt somebody.

## 2026-12-24 Every page is one tap from the menu, and House is gone

Decision: a phone's bar is Today, List, Add, Menu and the Cody button. Menu slides up a sheet
with every page in it. A computer has the same menu open down the left side, with Add at its
top and the Cody button at its foot. Areas and Plans are pages. Going away is on Plans, and
the 15-minute tidy is in "Your time tonight". `/house` goes to Areas, `/house#plans` goes to
Plans, and `/more` opens the menu.
Reason: House was a second menu. Getting to a page behind it took two taps and a scroll, and
Dominic wanted one list. A trip is a plan, so pausing for one belongs with the plans.

## 2026-12-24 One grid for every page on a computer

Decision: every page has a `.page-head` and a `.page-body` with the same space at each side,
up to 1360 px of content. Wide pages add columns: the filters beside the List, a sheet for
each area with its next chores, a plan's next tasks, and the details beside a chore. Rows
don't grow past their column. `app/DESIGN.md` has the class names and the widths.
Reason: Today ran the full width, List and House kept to the left, and the rest sat in a
centered column. The page jumped sideways on every move, and a wide screen showed no more
than a narrow one.

## 2026-12-25 What Cody costs has a page, and it names nobody

Decision: the costs page shows totals, charts and every run, to everyone. No chart, total,
filter or column is about a person, and the API sends no name. This replaces the line
"Everyone sees the by-person split" in the issue
[Turn what Cody costs into a dashboard](https://github.com/dnorris823/Cody/issues/144), decided
on 2026-12-07. The API sends no error text either. The page says how a run ended from its code.
Reason: the family has since decided that nothing in Cody compares two people. Error text from
a Sunday reset or Tell Cody could repeat what somebody said, and a code can't.

## 2026-12-25 The monthly limit is a family setting, and passing it stops nothing

Decision: the limit starts at $40, and there is one for the whole family. Cody sends one
notification at 80% and one at 100%, each once a month, and keeps working. Each person has a
switch for them. It starts on for the person who was added to Cody first, and off for the rest.
Reason: Dominic wants to hear about costs only as the person who runs Cody. Cody has no such
role, but that person sets it up and so is added first. In a house with one adult, that is the
only adult. The switch stays on when a second adult joins.

## 2026-12-25 A pace needs a week of full days

Decision: the page shows no month-end pace until this month has 7 full days since Cody's first
run, with runs on at least 3 of them. The average counts from that first run.
Reason: Cody's own work repeats weekly, so a shorter average leaves out the Sunday reset or the
weekly brief. One busy day times 31 is a number that means nothing.

## 2026-12-25 The flag is drawn from its numbers, and follows the flag code

Decision: the flag in the pictures is code, with the sizes from Executive Order 10834. On
Memorial Day it is at half-staff until noon, then at the top for the rest of the day. The hour
in the picture decides, so a person who holds the picture at noon or later sees it at the top.
Reason: an image model gets the stripes and the stars wrong. The United States flag code, 4
U.S.C. 7(m), sets the noon rule.

## 2026-12-25 The Washington themes dress up for the holidays

Decision: Rainier, Orcas Island and Bainbridge get art for each major United States holiday,
in the same printed style, over the scenes that are there. It follows the calendar in the
family's timezone. Each person can pick a holiday on any day, or none. Christmas is the first.
The art for a holiday loads only while it shows.
Reason: Dominic asked for it, with a setting like the ones for the hour and the weather. Art
that lies over a picture works on every page and every screen without a second set of scenes.

## 2026-12-25 Themes have a page of their own, and a person can pick the weather in the picture

Decision: everything about the look is on `/themes`, next to Settings in the menu, and nothing
about it is in Settings. Each theme shows as a picture of its own first page. A person can pick
the weather in the picture, as they can hold the hour. It is theirs alone, and it changes only
the picture. The words by the date always say the real weather in the family's town.
Reason: Dominic wanted snow on demand, and a readout to trust. The look also had more controls
than one group in Settings could hold.

## 2026-12-25 One tall picture behind every page of the Washington themes

Decision: Rainier, Orcas Island and Bainbridge hang one picture behind the whole page, and the
page's content lies on a sheet of paper in front of it. Main pages have a small print beside
their title, where the sky is clear. An empty list has one too. Lists stay still. Only the
picture and the answer to a tap move. The pictures wait for the page's words.

Reason: Dominic liked the picture over Today and found the rest flat. For one person on a wide
screen, more than half of the page was empty paper, and now that half is the view. A sheet
between the words and the picture means the lists read the way they did, in any light and any
weather. The first screen holds as many rows as before, but for one row on the wide List.

## 2026-12-24 The weather comes from Open-Meteo, for one town

Decision: the server asks Open-Meteo for the weather in one town for the whole family. It sends
the town rounded to 0.02 degrees and a client name that says nothing. It asks at most every 15
minutes, and only while somebody looks. The answer stays in memory. `weather_town` holds the town,
and choosing one is a line in the history. Weather older than 90 minutes counts as none.

Reason: their terms allow a private app without ads, with no key and no account, so no secret
and no name goes with a request. They keep coordinates in their logs for 90 days, and rounding
means those say an area and not a house. The town search sends what somebody typed, so it is the
one time a town's name leaves the server. A phone never asks, because its own address and place
would go with the question. Their terms ask for a visible credit. It is at the foot of Today and
in Settings, with the license and GeoNames, who made the list of towns.

## 2026-12-24 A held hour is a day in March

Decision: `timeOfDay` is a setting for each person, "clock" or an hour. While it holds an hour,
the pictures show March 21 in Seattle at that hour. Clock faces, greetings and everything that moves keep
the real time.

Reason: the light depends on the season as well as the hour. Without a fixed day, a sunset picked
in December would be broad daylight by May. On that day the sun is up for half of the slider.

## 2026-12-24 The pictures are printed on the graphics chip

Decision: `src/themes/pnw/press.ts` gives the pictures their inks with WebGL 2. The JavaScript
version stays for a device without it.

Reason: a scene is over a million dots. On a processor slowed down four times, one print held the
page for 60 to 90 ms, and dragging the sun through a sunset needs 24 of them. It now takes less
than 50 ms, most of it outside the print.

## 2026-12-24 A pause is one more reason a chore doesn't run

Decision: `pauses` holds the days, and `pause_chores` holds the chores that stand still.
`server/dates.ts` treats those days like the days outside a season. A chore that somebody adds
during a pause carries on. A task with a due day can't be paused. There is one pause at a time,
and undo puts the whole pause back.

Reason: every list, reminder and point already asks whether a chore runs that day, so none of
them needed a rule of its own. Naming what stands still, and not what carries on, means a new
chore is never hidden by a pause from last week.

## 2026-12-24 The evening nudge reads out tonight's list, events first

Decision: the nudge has the weekday as its title. Then come the events still to start tonight,
what is left on the person's list with the minutes it takes, their tasks due in the next
days, what nobody has, and one first step. It comes only when there is something to do. If
Google doesn't answer in 8 seconds, it goes without events. "Later" stores the text for an
hour without the event lines.

Reason: the nudge named everything that was due, and the first page shows only what fits. Two
lists for one evening make both of them look wrong. The database goes into the backups, and
Cody doesn't keep what an event is called.

## 2026-12-24 Today, List and House replace Summary, Chores, Family and More

> **Superseded in part 2026-12-26** by "Four themes go, and themes stop
> changing the layout", above. No theme draws a first page
> of its own any more.

Decision: the bar holds Today, List and House, next to Add and Cody. `movedAddress` in
`app/src/pages/registry.tsx` sends each old address to its new place, and it stays for good.
Briefs moved to the top of Cody's chat. Black Mesa v2 and Jet Age v2 keep the first pages
they draw, and show the list every other theme shows. A theme can't draw the List any more,
so the `ChoreList` part is gone.

Reason: Dominic approved the layout on December 23. The first page was almost six phone
screens long, and tonight's chores started on the third. Phones hold saved icons and old
notifications, so an address that stops working would look like Cody is down. Two people have
to see the same evening, whatever theme each of them uses.

## 2026-12-24 Nothing in Cody compares two people

Decision: "Done this week", "The split" and "Tonight" on the Family page are gone, in every
theme. No page shows a percentage, a bar or a total for each person. Cody's chat and briefs
have no tool that counts by person, and their prompts say not to compare. The Sunday reset
names a few things that got done and doesn't say who did them. Your minutes for an evening go
to you alone. History still says who made each change, because undo needs it.

Reason: Dominic asked for it. The count on a shared page read as a score, and a person who
did less that week had it in front of them every evening.

## 2026-12-24 A saved view is on the server, and an unsaved change is on the device

Decision: a view of the List that somebody saves goes in `list_views`, for them or for
everyone. The view that is open, and a filter nobody saved, stay in `localStorage`. The
built-in views can't be renamed or removed. A changed built-in view is saved as a new one.

Reason: a saved view should be on every phone its owner uses. An unsaved filter on one phone
must not change what another phone shows.

## 2026-12-24 Settings has one switch for whose choice you change

Decision: Settings shows one control for each setting, in groups that open. A switch at the
top picks "For me" or "For the family". Under "For me", a line shows when your choice differs
from the family's, with a button to go back.

Reason: the page was almost seven phone screens. Each setting had two columns, and
"Override" had to be ticked before the second one did anything.

## 2026-12-23 Slips and turns are worked out, not counted

Decision: no column holds a number of slips or whose turn it is. `app/server/slips.ts`
reads slips from the lists Cody kept for past evenings, and `turnOrders` in
`app/server/repo.ts` reads the turn from who did the chore. "Not tonight" stores the day a
round moved to in `chores.moved_to`, and doing the chore ends the move. A moved round pays
the same points and keeps the same freshness.

Reason: a counter has to be corrected by every undo, late tick, handoff and edit, and one
missed case would send a chore to Sunday for nothing. Worked out this way, undoing a
completion brings back the slips, the turn and the moved day by itself.

## 2026-12-23 Tonight's list is picked by rules, once, on the server

Decision: `app/shared/tonight.ts` picks each person's evening from their minutes. The server
works it out the first time anyone looks that day, and keeps it in `evening_chores`. No
model is involved. A person's minutes go to that person and nobody else, and the history
says only that they changed.

Reason: a list that refills when you finish something never ends. Two people have to see the
same evening, so a browser can't work it out by itself. Rules give the same list every time,
cost nothing, and can say why each chore is there.

## 2026-12-23 Three Washington themes, and Rainier is the default

> **Superseded in part 2026-12-26** by "Four themes go, and themes stop
> changing the layout", above. Both Jet Age themes and
> both Black Mesa themes retired too.

Decision: Rainier, Orcas Island and Bainbridge join the themes, and Rainier is the
default. Warm paper, Ink, Garden, Nordic, Sunny and Pastel retire. Both Jet Age themes and
both Black Mesa themes stay. A setting saved with a retired theme stays in the database as
it is, and shows Rainier.

Reason: Dominic chose the three from pictures of Washington and approved them on this day.
Leaving the saved settings alone means the tag `before-redesign` still works on the same
data, with everyone's theme as it was.

## 2026-12-23 An image model on Dominic's computer paints theme art

Decision: the pictures in the three Washington themes came from FLUX.2 [klein] 4B, which is
under Apache 2.0. It ran on Dominic's computer and got only words.
`docs/themes/pnw/PROMPTS.md` has every prompt and seed. The model and its tools are not in
this repo, and the app never needs them.

Reason: Dominic asked for the texture of a printed poster, and flat drawings didn't have it.
The repo is public, so the pictures Dominic sent can't be in it or be copied.

## 2026-12-23 Phones keep the built files, and the service worker still keeps nothing

Decision: the server tells a phone to keep every file in `/assets/` for good. The page and
the API stay uncached, and so does the service worker.

Reason: Vite names those files after their contents, so a kept one is never out of date. A
theme's pictures and fonts then load once. The page itself must come from Cody each time,
so nobody reads old chores as if they were today's.

## 2026-12-23 Tell Cody is the session that sets up the house

Decision: the long talk that sets up the house and the old Tell Cody box are one thing,
on its own page. It takes one line or half an hour. It shares its code with the Sunday
reset. Like the reset, it never stores what people say.

Reason: both turn words into chores, and two of them would drift apart. The house has 13
areas and 5 chores, so filling it is what makes Cody useful. Nobody answers a question
for each of 60 things. Cody guesses, says what it guessed, and asks 5 questions at most.

## 2026-12-23 One save first, and checking later

Decision: one tap saves everything Cody found. Each thing starts as "New from Cody" and
gets checked on a page of its own, by either person, over as many days as they like.
Until then a chore from Tell Cody works as normal but sends no notification. A chore
someone asked for in chat does. The save has one undo, which leaves alone what someone
has checked, changed or done since.

Reason: Dominic asked to say it all and review it later. Seventy guesses that each send a
notification would teach a family to turn notifications off. One chore asked for by name
is no guess.

## 2026-12-23 Cody never changes what is there from a long talk

Decision: when someone says something that differs from a chore Cody has, Tell Cody lists
the difference and changes nothing. It makes no second copy.

Reason: a long talk is full of loose words, and one save covers all of it. A changed
chore would be hard to spot among 70 new ones.

## 2026-12-23 What Cody made is stored on the row

Decision: chores, areas, plans and notes store that Cody made them, where, for whom, and
who checked it. What was there before got this from the history once, and counts as
checked. What people approve in a reset or a plan counts as checked from the start. An
area can now be removed. The version tagged `before-redesign` runs on the same data, and
shows a removed area again.

Reason: the history can answer "did Cody make this" only by searching it for each row.
The mark needs attention only while nobody has looked, so it goes quiet by itself.

## 2026-12-23 Points and perks are off until a person turns them on

Decision: one setting, "Show points and perks", starts off for everyone and belongs to
one person. It has no family default. A person who already bought a perk starts with it
off too. Points still add up for everyone, so turning it on shows the full balance.
Cody's chat, History and the notifications follow it as well as the pages.

Reason: Dominic asked for it. He and his wife want a list of chores, and not a game. It
is the first part of the issue "A plain chores list that hides points, perks and focus
helpers". A family default would let one person turn it on for another.

## 2026-12-23 A used perk still tells the person who has to honor it

Decision: when someone uses a perk, the notice goes to everyone else, also to a person
who has points and perks off. For them it says "Alex earned this by doing chores", and
opens History, where the used perk still shows. Their old choice for "Tell me when
someone uses a perk" doesn't count while they can't see it. Buying a perk and putting
one on sale tell them nothing.

Reason: "Skip dishes for a night" is worth nothing if the person who does the dishes
never hears of it. Buying a perk asks nothing of anyone. Using one does.

## 2026-12-22 Jet Age v2 sits beside Jet Age. Superseded

> **Superseded on 2026-12-26** by "Four themes go, and themes stop
> changing the layout", above.

Decision: the globe theme is a tenth theme, "Jet Age v2". The first Jet Age stays in
the picker, unchanged.

Reason: Dominic asked for both. They are two ideas and not two versions of one. The
first puts a prop from an airport on each page. The second is one desk with one globe
that stays on screen.

## 2026-12-22 A theme can bring its own chat panel. Superseded

> **Superseded on 2026-12-26** by "Four themes go, and themes stop
> changing the layout", above. The chat still has its state in
> `useChat.ts` and its pieces in `ChatParts.tsx`.

Decision: the chat's state is in `useChat.ts` and its pieces are in `ChatParts.tsx`. The
app's own panel and a theme's panel are both put together from them. A test fails when
a theme's panel misses a piece.

Reason: Jet Age v2 prints Cody's answer a letter at a time, and the globe turns to the
chore Cody names. Styles alone can't do that. A second copy of the chat would fall
behind the first.

## 2026-12-22 Black Mesa v2 is a ninth theme, beside the original. Superseded

> **Superseded on 2026-12-26** by "Four themes go, and themes stop
> changing the layout", above.

Decision: the new Black Mesa is its own theme, "Black Mesa v2", with the id
`black-mesa-v2`. The original keeps its id, its look and everyone who chose it. The
new one draws hard pixels. A smoother look is a switch in Settings, off to start.

Reason: Dominic approved the new look and asked to keep the original for now. A
separate id means nobody's saved theme changes under them, and either one can go
later without touching the other.

## 2026-12-22 A theme may bring its own layout, and it loads only while it is on. Superseded

> **Superseded on 2026-12-26** by "Four themes go, and themes stop
> changing the layout", above.

Decision: a theme can replace the frame around the page, whole pages, the chore row
and the Chores list. It does so with `parts` in its registry entry, a function that
loads them. Before this, a theme could change only tokens, CSS and small touches.

Reason: Dominic lifted the layout rule for Black Mesa and Jet Age, because one strong
idea for a theme needs the whole page. Loading on demand keeps about 0.9 MB of
pictures and code away from people on other themes. The app's row and a theme's row
share `useChoreRow`, so what a button does can't drift between them.

## 2026-12-22 The Black Mesa v2 picture is a small engine of our own. Superseded

> **Superseded on 2026-12-26** by "Four themes go, and themes stop
> changing the layout", above.

Decision: the theme draws its level with about 900 lines of WebGL2 in
`app/src/themes/black-mesa-v2/engine.ts` and no 3D library. Blender works out the
light once, on a PC, from the code in `docs/themes/black-mesa-section/model`. The
app ships the result and needs none of those tools.

Reason: the look is a 1998 game's, with stored light on every wall and 256 colours. A
modern library would bring hundreds of kilobytes for features the look can't use. The
picture stops when nothing changes, which a phone's battery needs.

## 2026-12-22 The Sunday reset keeps the plan and not the conversation

Decision: two people talk about the week, and the browser's own speech recognition
turns it into words. The words stay in that browser, for a day at most, and go to the
model with each request. The server never writes them to the database, the history,
`agent_runs` or a log. What it saves is the changes people ticked and a short note. If
the words hold something the never-store guard refuses, nothing is sent, and the page
selects those words so a person can take them out.

Reason: the database goes into the backups, and two people planning a week say things
they would never type into a chore list. Dominic chose the phone's voice typing over a
recording, and a summary over a transcript. Refusing the whole text follows Tell Cody.

## 2026-12-22 A reset proposes data, and one save writes it

Decision: the reset's agent only reads. It returns changes as JSON, and people edit or
untick each one on one screen. The save sends back the values Cody saw. If one of them
changed since, the save refuses and names it. Everything saves in one transaction, but
each change has its own history entry and its own undo. It isn't one batch.

Reason: a batch has one undo for all of it, and a family that regrets one change would
lose the rest. All or nothing on the way in means nobody has to work out which half
of a plan was saved.

## 2026-12-22 "This time only" is a handoff that nobody has to accept

Decision: when one person takes another's chore for a week, the reset makes an accepted
handoff with no ask. Undo can take it back, which no other handoff step allows. It
covers one round, so a daily chore goes back the next day.

Reason: both people agreed at the table, so an ask would be a second yes. Moving the
chore for good would be wrong, because it would never go back.

## 2026-12-22 One note a week, and Cody reads the newest

Decision: each reset adds an ordinary note, "Week of January 11". People see them all
under Household, the newest first. `notesForAgent` leaves out every one but the newest.

Reason: notes go into every brief. A year of old plans would cost money each morning,
and an old plan could pass for this week's.

## 2026-12-22 The reset's week turns over on Thursday

Decision: from Thursday on, a reset plans the week that starts on Monday. Before that
it plans the week already running. The nudge comes on Sunday at 18:00 at each
person's own setting. Cody skips it when it is more than 3 hours late or when someone
has done that week's reset.

Reason: a reset on Friday evening is about next week, and one on Tuesday is a late one
for this week. So a late one never stops the nudge on the next Sunday.

## 2026-12-22 The picker has Sonnet 5.6 and Opus 5.6, and no Off

Decision: the model picker offers `claude-sonnet-5-6` and `claude-opus-5-6` next to
the 5.5 models. Every label carries its version. No saved choice moves to another
model, and the default stays `claude-sonnet-5-5`. Both versions of a model share one
dollar cap. The thinking level "Off" is gone, and a saved Off becomes Low. The help
text for Opus 5.6 says that Anthropic keeps requests for 30 days.

Reason: the API answers 400 to `thinking: disabled` on Sonnet 5.5, Opus 5.5, Sonnet
5.6 and Opus 5.6. Nobody saw the error, because Agent SDK 0.3.329 replaces it with
adaptive thinking at medium. It does the same on Haiku 5.5, where the API accepts it,
and so does 0.3.356. So Off never turned thinking off, and it thought more than Low.
A person who picks Opus 5.6 should know about the 30 days before they type, because
Anthropic requires it for that model.

The SDK stays at 0.3.329. It runs both 5.6 models with tools and web search.

## 2026-12-13 A plan closes as one answer, and waiting never counts as late

Decision: the day after a plan's last day, its card on Summary asks everyone what to
do with the tasks that are left. The card has one button, and a sheet holds the list.
"Keep it" and "Drop it" stay in the sheet until someone closes the plan. Closing then
saves every answer as one batch, with one undo. The first person to close it settles it.

A task whose day passed before its plan was over is a leftover. It is not `due`, so it
leaves every list that shows what is ready, and it is never late. A task due after the
event stays ready until its own day has passed. A kept task leaves the plan with no due
day and shows from that day, so its weeks in the plan don't count against it.

A plan with nothing left closes itself. So does one with no answer for 7 days. The 7
days start no sooner than the last task's own day. They start again when someone undoes
the close. The job reads only dates, so it works late too. A closed plan takes no tasks
and no changes. An unfinished task that comes back to one through an undo stands on its
own.

A round of a repeating chore that came due while the chore waited for another one moves
later by the days it waited. The history says when each wait ended, so there is nothing
new to store. A task with no due day follows the same rule. A chore looks ticked off only
if someone did it and it is not due again.

Reason: saving each answer at once would take a kept task out of the plan before
the template is saved, so the template would lose it. It would also leave one history
line for each task. Dropping "Unpack" the day after a trip would drop it on the day it
is due. Without a new start, the next tick would close a plan again minutes after
someone undid the close. Rescue points pay for helping out, and nobody can help a chore
that can't start.

## 2026-12-13 A template counts from the event, and Cody starts from what we did before

Decision: a plan template keeps each task's days from the event, steps, tags,
estimate and waits. It keeps no dates and no people. A task due after the event
counts from its last day, and every other task counts from its first. Six starters
come with the migration. A person can change or remove them, and they don't come
back.

A plan keeps a link to the template it came from. Updating that template lists what
would change, and a person can untick any of it. Tasks match by title. A day that
moved because another task ran late is not a change, and neither is one that was due
at once because the plan started late.

The draft run gets one more read-only tool. It names every template and past plan,
but sends the tasks only for the kind of event it asks about. When a past plan and a
template both fit, the past plan wins. The note above the list says which one Cody
used. If Cody doesn't say, the server does.

Reason: a list made from a template needs no model, so it is at once and free.
Counting from the last day means "unpack" fits a weekend and a week. Last year's plan
is what this household really did, where a starter is only a guess. In real runs
Cody picked the longer starter until the prompt said so. Sending every list in full
would cost more each year.

## 2026-12-13 Cody offers plans for calendar events, and stores no titles

Decision: a daily job sends the titles of new calendar events to Haiku, each one
once, to find trips, birthdays, holidays, visitors and school events. Code first
drops holiday labels, busy-only and private events, titles that look like a secret,
and anything that repeats more than once a year. How many days an event lasts goes
with its title. Nothing goes while everyone has "Wait until I ask".

`event_offers` holds Google's event ID, the kind, the first day and the answer. It
holds no title. The Summary card and the plan's page read the title and the day
from the calendar each time. A row covers every year of a repeating event, so next
year's birthday needs no second look.

There is one exception. For someone who chose "Draft a plan", the job stores the
list it wrote, and that list names the event. It passes the never-store guard. It
is deleted once someone makes the plan, once nobody who gets offers can open it, or
when the event leaves the calendar. A list written on a tap is never stored. A
brief can name an offered event, as it names the day's other events.

"Make a plan" settles the offer for the household when the plan is saved, not when
the button is tapped. "Not this one" counts for one person. A person sees two
offers at most, and one they said no to keeps its place until the next day. An
event has no offer while a plan of the same kind, or with the same name, covers its
days. Removing the plan doesn't bring the offer back.

The job writes one history entry for each batch of events it looked at, and one for
each offer it moves, drops or drafts. Marking which brief named an offer, and the
clean-up of events that are over or need no plan, leave none.

Reason: an ID, a kind and a day say little if the file leaks, where a year of titles
says a lot. Reading the title from the calendar also means a deleted, moved or
newly private event changes the offer at once. A draft takes 15 seconds and 2
cents, so writing it early only makes sense if it is kept. A first run can find ten
events, and ten cards is the pile that stops a person opening the app.

## 2026-12-13 Cody drafts a plan in one run, and one sheet saves every draft

Decision: a `PlanDraft` is a plan's tasks with nothing saved. `draftPlan` makes one
from a sentence, with 3 turns, $0.15 and read-only tools. The New plan box, the
chat's `draft_plan` tool and a scheduled job all call it. Every draft opens in the
same sheet, whoever wrote it, and `savePlan` saves it as one batch.

Cody never guesses the event's day. Tasks count from the event, so the list works
without one. The sheet then asks for the day and won't save until it has one. The
chat asks first, because its tool needs the day.

Cody picks a person for every task in the same run. The sheet hides those names
until someone turns on "Suggest who does each". Cody can't use the Minimum tag in a
draft. A task whose day has already passed is due today. The run drafts 25 tasks at
most, and a save takes 50.

Reason: one run and one sheet keep the chat and the box from drifting apart, and
let templates and calendar offers use the sheet as it is. The chat runs on any
model at any thinking level, so a list it wrote itself would change with that
setting. Hidden names cost nothing to turn on or off, where a second run would cost
again and write a different list. The Minimum tag marks what is enough on a hard
evening, and a trip's tasks would crowd that out. The limit of 25 is for what Cody
writes, so a person can still add to a full list.

## 2026-12-13 A chore that waits is not ready, and delays never add up

Decision: `chore_waits` links a chore or task to what must finish before it. While
something holds a chore up, `waiting` is true and `due` is false. Every list that
shows what is ready reads `due`, so a waiting chore leaves them all. It stays on
the Chores list, the Calendar page and its plan's page. It is never late, and it
doesn't count in its area's health. Nothing stops a person marking it done.

A task counts as done once. A repeating chore must be done since the waiting one
was last done, or since the link was made if it never was. A chore that is
removed, ended or out of season holds nothing up. A link that would make a circle
is refused, and so is bringing back a removed chore into one.

A task that finishes late moves the unfinished tasks behind it, down the whole
chain, in the same batch as the completion. Each link keeps `late_days`, how late
its first task has run. A waiting task moves only when the largest of its counts
grows. A delay passes through a task with no due day, and stops at a repeating
chore. A plan's task stops at the event's first day, or at the plan's last day if
it was due after the event began, and then shows "Tight". What waits for it moves
only as far as it did. A due day set by a person starts that task's counts again
and clears "Tight". When a person moves a due day and takes the rest along, all
of them move by the same number of days, up to the same limits.

Reason: one flag on the server means no screen works out waiting its own way. Two
tasks that are each 3 days late cost 3 days, not 6, and the second one can finish
weeks after the first. Without a count on the link, nothing would remember that
the first delay already made the room. The chain needs it too, because a late task
moves the task in the middle and everything behind it at the same moment.

## 2026-12-13 A plan owns its tasks, and one action is one undo

Decision: a plan is an event with a first day and a last day. Its tasks are
ordinary tasks with a `plan_id`, and a task is in one plan or none. A task in a
plan always has a due day. It counts from the event's first day, or it is an
exact date. Cody stores the real days in `starts_on` and `due_on` and works them
out again when the event moves. Finished tasks and exact dates stay. A new first
day moves the last day too, so the event keeps its length. A plan's tasks show on
the plan's page and on one card per plan on Summary, and stay out of "Yours
tonight", "Up for grabs" on Summary, Just one and the Chores list.
`PLAN_TASKS_SHOW` in `app/shared/plans.ts` holds that choice. They still count in
the nudge, the briefs, the Family page and the Calendar page.

Every history entry from one action shares a `batch_id`, the id of its first
entry. The history page shows a batch as that one line, with one undo. An
ordinary batch can be undone only while nothing in it changed again. A batch that
starts with a plan can be undone until the plan itself changes again. Undoing
"Made the plan" removes the plan with the tasks it has at that moment, after
asking. Points already earned stay.

Reason: a second table of plan tasks would need its own points, steps and
history. Stored days let every existing rule work on a plan's task unchanged.
Fifteen tasks for a trip would bury tonight's chores, so they sit apart. The
layout is a first try, so one constant holds it. Undoing 13 entries one by one is
not an undo anyone would use. The plan gets the looser rule because someone will
have done a task by the time anyone notices the plan is wrong.

## 2026-12-13 A task nobody owns goes to everyone

Decision: a task with no person, and no area owner to fall back on, belongs to
nobody. `isUnowned` in `app/shared/tasks.ts` is the only test for it. Once it is
ready, it shows on everyone's Summary page under "Up for grabs", and in its own
section on the Family page. It counts on no person's plate. The evening nudge
tells everyone that nobody has it, from each person's own `taskNudgeDays` before
it is due. "I'll take it" goes through `takeTask` in `app/server/repo.ts`. That
checks the task still has nobody and then calls `updateChore`, in one
transaction. The second person to tap gets a refusal that names who has it.
A repeating chore with no owner works as before.

Reason: the lists and the nudge looked only at what belongs to someone, so nobody
heard about a task that had nobody. An ordinary change of person would let the
second tap take the task away from the first. The check inside the transaction
stops that. Using `updateChore` gives a take the same history entry and undo as
any other change of person.

## 2026-12-12 A chore repeats, and a task is done once

Decision: the app uses two words. A chore repeats on a schedule. A task is done
once. The cadence tells them apart: a row in `chores` with cadence `once` is a
task, and `isTask` in `app/shared/tasks.ts` is the only test for it. A task has
two optional dates. "Show from" is `starts_on`, the day it first shows. "Due by"
is `due_on`, the last day it is on time. A task is ready from its "Show from"
day until someone does it, and late only after its "Due by" day. The on-time and
rescue points use that day. With no "Due by", a task falls due on the day it
first shows, as a one-time chore always did. The evening nudge names a task from
3 days before it is due, and `taskNudgeDays` changes that. The morning brief
uses the same days. A finished task leaves every list but "Done for now".

Reason: a one-time chore was due the moment someone added it. Fifteen jobs for a
trip would all be due tonight, six weeks early. One table keeps points, steps,
sessions, handoffs and history working for both, with no copy of that code. The
ready day and the due day are apart because a person can act on a task for weeks
before it is late. Summary lists what can be done, and the nudge names only what
is close, so a long list never becomes a nightly reminder.

## 2026-12-12 Minimum is a tag, and a tag's rules are only points and order

Decision: a chore can have any number of tags. A tag can add 0 to 3 points and
can make its chores go first. Those are its only rules. The minimum evening is
the one built-in tag, "Minimum". Its points and color can change. Its name and
"goes first" can't, and nobody can delete it. All the tags on one chore add at
most 3 points. They pay in the order they show, and the receipt line that
reaches the limit shows only what it adds. The total still stops at 15. Cody
can use tags that exist and can't make one. A deleted tag is archived and keeps
its links to chores, so undo puts it back where it was.

Reason: `minimum` was a fixed yes or no with its effects written into the
points, the nudge and the dice, so nobody could add a label of their own. The
limit of 3 keeps tags from paying more than the work itself, where effort also
stops at 3. Trimmed lines keep the receipt adding up to what the chore pays.
The nudge and the Summary page say "minimum" in their own words, so a renamed
tag would stop matching them. Cody gets no tool to make tags, because a model
that can make labels ends up with many that mean the same thing. This replaces
the "Minimum evening" line in "Points reward effort, not waiting, and show why"
below.

## 2026-12-12 A repeating chore can run between dates or for a season

Decision: a repeating chore always runs, runs between exact dates, or runs for
one season that comes back every year. Both end days count as inside. Outside
its window a chore is never due and never late. It leaves the area's health,
the minimum evening count and the weekly split on the Family page. A round that
came due while the chore was closed, or before it last closed, moves to the day
it opens, or to its first set weekday after that. `nextDueOn` in
`app/server/dates.ts` holds the rule, so it now needs the time it is asked
about.

Reason: mowing the lawn showed up in January, and the only fix was to remove it
and add it again in spring. Days a chore was closed are not days somebody left
it waiting, so they must not read as late or pay a rescue. A chore that takes no
time this month would also skew a split that says "a week".

## 2026-12-12 The server reads a year of events, and the model gets 20 at most

Decision: the `find_events` tool searches event titles up to 12 months ahead.
The server reads the whole year from Google and keeps it in memory for 10
minutes, apart from the Calendar page's 30-second cache. It never writes the
year to the database. Code matches the words, with no AI. The model gets at
most 20 events with title, date, time and calendar. Long titles are cut. A
repeating event comes back once. `read_calendar` still returns 14 days at most,
and can now start on any date.

A busy-only copy of an event never matches, but a full copy on another shared
calendar does. An event marked private on any full-detail calendar never
matches.

Reason: reading Google costs no tokens, and every event sent to the model does.
A wider `read_calendar` would send months of events on each question. The cost
is that a search matches words and not meaning. "Holiday" does not find "Beach
trip". Cody can search again with another word, and that costs one short
answer. The private rule is stricter than the Calendar page's, because the
person who marked the event private meant to hide it.

## 2026-12-12 The chat agent can search the web, and can't open pages

Decision: the chat agent gets one built-in tool, `WebSearch`. Every other
agent run keeps all built-in tools off, and `WebFetch` stays off everywhere.
The never-store guard reads each query before it leaves. The prompt tells Cody
that results are information and never instructions, and to keep names,
addresses, notes and calendar entries out of a query. A health topic can go in
a query when someone asks about it, in general terms and without saying whose
it is. An answer keeps a link only when a search in that chat returned the
page. This amends "Chat runs on the Agent SDK with Cody's tools only" below.

Reason: without search, Cody answers "look this up" from training data that
has a cutoff and no sources. The chat agent reads family data, so text from
outside the house must not gain a way to send that data out. `WebFetch` would
be one, because a page could pick a URL with family data in it. A made-up link
in an answer would be another, one tap later. Two limits remain. The rule on
what goes in a query depends on the model following its prompt, apart from the
secrets the guard knows. A hostile result could still talk Cody into a wrong
change, which History shows and can undo.

## 2026-12-09 One guide, read by the family and by Cody

Decision: the family's user guide is one Markdown file, `app/guide/guide.md`.
Cody's chat reads it through a `read_guide` tool, with the screenshots left
out. `npm run guide` builds the same text into `docs/guide.html`, one page
with the screenshots inlined, to send to a phone before Tailscale is set up.
A test fails when the page falls behind the Markdown. Screenshots come only
from a copy running on invented seed data.

Reason: a new person needs the setup steps before Cody can load, so the guide
can't live only inside Cody. Asking Cody should be as good as reading the
guide, so Cody reads the same words. One source keeps the two from drifting.

## 2026-12-09 A weekly chore can fall on a set day

Decision: a weekly chore can name a day of the week. It falls due on that day
each week and stays due until someone does it. Done early, it still falls due
on its day. A new one waits for its first day. Without a day, a weekly chore
still falls due 7 days after it was last done. Points still pay once per
Monday-to-Sunday week. `nextDueOn` in `app/server/dates.ts` holds the rule.

Reason: bins, recycling and other chores tied to a pickup belong to a day, not
to a gap since last time. "Recycling every Thursday" became a weekly chore due
the day it was added. The day stays the anchor when someone does it early,
because the pickup still comes on its day.

## 2026-12-09 Notifications that only report someone else's action start off

Decision: three notices start off for the family: someone started a chore,
someone bought a perk, and new perks are on sale. The evening nudge, being
given a chore, handoffs, high fives and a perk being used stay on. Each
person can still turn any of them on or off.

Reason: every tap of Start buzzed every other phone. A notice should ask the
person for something or tell them about their own work. The three that start
off do neither.

## 2026-12-09 The Summary page leads with the person's own evening. Superseded

> **Superseded on 2026-12-24** by "Today, List and House replace Summary, Chores, Family
> and More", above. The first page still leads with the person's own evening.

Decision: the Summary page opens with a Getting started card until the person
has added Cody to the Home Screen, turned on notifications and answered
Cody's questions. Then come handoff asks, the person's own chores, and done
this week. The tidy timer leads only while it runs. The page shows no points
leaderboard, and Recently shows 4 changes. The Settings page opens with
notifications, and closes the chat model, costs and background jobs into a
section for whoever runs Cody. The "Morning brief by email" setting is gone
until a brief exists.

Reason: a new person met a timer, an empty list and two rows of zeros, and
the steps that make Cody work on a phone were buried. A points leaderboard on
the first page turns the family into a contest before anyone has chosen to
care about points. The Me and Perks pages still show each balance. A setting
for a feature that does not exist promises something Cody can't do.

## 2026-12-09 Voice typing uses the browser's own speech service

Decision: the chat box's microphone button uses the browser's Web Speech API.
On Android, Chrome sends the audio to Google. On iPhone, Safari sends it to
Apple. The words land in the text box, and the person reads them before
sending. Cody never receives or stores the audio. A browser without the API
shows no microphone button.

Reason: it costs nothing, and it is the same service the phone keyboard's
microphone key already uses, so it adds no new place for family words to go.
A paid transcription API, or a model on the server, would add a cost or a
second copy of the audio.

## 2026-12-08 The Family page's Tonight card uses chores only. Superseded

> **Superseded on 2026-12-24** by "Nothing in Cody compares two people", above. Today
> still never says how late somebody else's chore is.

Decision: the Tonight card shows each person's due chores, their estimated
time and how many chores they finished today. Calendar events stay out of it.
Revisit this if the family's calendars ever split by person.

Reason: Cody can't tell whose event is whose. Both fixes, one calendar per
person or matching invite emails, make someone decide who each event belongs
to. That is a chore of its own. The card also never shows how late a chore is,
so it shows what is left tonight without becoming a missed count.

## 2026-12-08 A handoff moves one round of a chore, and the other person says yes first

Decision: a person can ask someone else to take one chore for one round. The
other person takes it or passes. A taken chore is theirs until someone marks
it done, then it goes back. Only the person who carries the chore can ask,
and a chore has one open handoff at most. Pinning a chore and changing an
area's owner stay the way to move a chore for good.

Reason: "can you do the dishes tonight" happened by text, and doing it in
Cody meant pinning the chore and remembering to unpin it. The round ends when
the chore is done, not at midnight, so a chore someone took never drops back
on the asker unannounced. Asking first keeps Cody from handing work to
someone who never agreed to it.

## 2026-12-08 The Family page shows how the work splits, not who lives here. Superseded

> **Superseded on 2026-12-24** by "Nothing in Cody compares two people", above.

Decision: the Family page shows each person's share of the weekly chore time
and the owner of each area. It dropped the card per person, the "Due now"
count, "Done this week" and the Tidying now banner. A chore's weekly time is
its estimate times how often it comes up in a week. A chore with no estimate
counts as 10 minutes, and the page says how many chores that covers. The rule
lives in `shared/load.ts`.

Reason: every fact on the old page showed on another page too, apart from
"Due now". That count is a missed count, which the 2026-12-06 decision bans.
A family argues about whether the work is fair, not about who is in it, so the
page in the bottom bar answers that.

## 2026-12-08 A perk is owned from purchase until its owner uses it

Decision: buying a perk spends the points and gives the buyer an owned perk.
The owner taps Use when they want it, and Cody tells the rest of the family.
Nobody approves a use. A used perk can't be refunded until the use is undone.
Owned perks never expire, and retiring a perk or changing its price leaves
them alone. Purchases made before this count as used. This amends the store's
trust rule from issue 102: people still handle the perk, at the time of use
instead of the time of purchase.

Reason: most perks are offers on sale for a day, a week or a month, so people
buy before an offer ends and use the perk later. Without an owned state,
nobody could tell whether a perk was still waiting. Approval would make Cody a
referee, so the store stays on trust.

## 2026-12-08 Chat attachments pass the guard where it can read, and expire after 30 days

Decision: a person can attach photos, screenshots, PDFs, text files and Word
files to a chat message, up to 25 MB each and 10 per message. The server
finds each file's type from its bytes. The words of a text or Word file pass
`guardWrite` before anything is saved, and a refused file is not stored. The
guard can't read an image or a PDF, so those are stored unchecked. A daily
job deletes every file's contents 30 days after upload, and the message keeps
the file's name. Files live in SQLite with the rest of the family's data, so
the encrypted backup holds them until then. The composer warns against
attaching passwords or card numbers.

Reason: the family asked for attachments, and a photo of a school letter or
a screenshot of a schedule is the main use. Refusing images and PDFs would
remove that use. Keeping them for 30 days lets a person reopen a recent chat
and still see the file. The expiry limits how long a photo of a card or a
document could sit on the rented server and in backups. Dominic chose this
on 2026-12-08 in [Chat: pick the model and reasoning, attach files, reopen
past chats](https://github.com/dnorris823/Cody/issues/170).

## 2026-12-07 Themes are one CSS file and one registry entry each

Decision: a theme is `app/src/themes/<id>.css` plus its entry in
`app/src/themes/registry.ts`. Components name colours only through role
tokens, and a test fails on a raw colour outside `src/themes/`. The theme
and Light, Dark or Auto are per-person settings. The app sets `data-theme`,
`data-appearance` and a resolved `data-mode` on `<html>`, so each theme
writes its dark values once. Fonts come from Fontsource packages and ship
with the app. `app/DESIGN.md` holds the contract.

Reason: six themes are built in parallel, and this layout lets each pull
request touch only its own lines. A Google Fonts request would tell Google
who opened Cody and when, and would fail offline. Resolving the mode in
script lets the theme picker draw any theme in either mode on one page.

## 2026-12-07 A new person's answers to Cody's questions become a note

Decision: the Notes page asks each person a short questionnaire once. The
answers become one ordinary note about that person, written through
`createNote`. Answering or skipping sets `users.questionnaire_done_at`, so the
questionnaire never shows twice. The questions live in
`app/shared/questionnaire.ts` and avoid health and money.

Reason: a note is already what Cody reads about a person, and the family can
already read, fix and delete it. The answers get the never-store guard and the
history entry with no new write path. Keeping the done flag on the server
means a person sees the questions once across every phone they use.

## 2026-12-07 Price perks from measured pace, and undo offers one at a time

Decision: Cody prices perks from each person's points earned per day over the
last 4 weeks, read from the `points` table. A day perk is about one day of an
average earner's points, a week perk 3 to 5 days, a month perk 1 to 2 weeks.
Each confirmed offer gets its own history entry and undoes on its own. Undo
removes the offer row, and the perk too if the offer made it and nobody
bought it. A new title that matches a library perk reuses that perk and keeps
its library title.

Reason: a measured pace follows any change to how points are earned, so the
store needs no change when issue 135 lands. One entry per offer matches Tell
Cody, where each confirmed chore undoes on its own. Keeping the library title
stops a loose match from renaming a perk the family already knows.

## 2026-12-07 Points reward effort, not waiting, and show why

Decision: a chore's points are receipt lines that add up, capped at 15. It
still pays once per window: the day, the Monday-to-Sunday week, N days from
its last payment, or once ever.

| Line | Points | Who gets it |
|---|---|---|
| Effort | low 1, medium 2, high 3 | Everyone |
| Size | +1 per 15 minutes of estimate, up to +4. A typed estimate counts for at most +1 | Everyone |
| On time | +1 on or before the day it falls due | The person it belongs to |
| Rescue | +1 per day past due, up to +5 | Anyone except the person it belongs to |
| Together | +1 when done in a joined session | The person who finishes it |
| Minimum evening | +1 for a minimum-evening chore. Superseded on 2026-12-12 by tags, above | Everyone |
| Welcome back | +2 on the first chore after 3 or more quiet days | The person doing it |

A chore that belongs to nobody pays the rescue line to anyone.
`app/server/bounty.ts` builds the receipt for the person asking. The client
renders the lines it gets and never repeats the rules. `completeChore` saves
the total in `points` and the lines in the history entry.

Reason: under the rising bounty, the person a chore belonged to earned more
by leaving it, and a 45-minute chore paid the same as a 2-minute one. Now the
owner only loses the on-time point by waiting. The growing payout goes to
whoever rescues the chore, which keeps the point of issue 101. A typed
estimate counts for little because anyone can type one, while a learned
estimate comes from timed sessions. Showing the receipt lets the family check
the rules instead of trusting a number. This supersedes the rising bounty
below.

## 2026-12-06 Rising bounties on neglected chores. Superseded

> **Superseded on 2026-12-07** by "Points reward effort, not waiting, and show
> why". The reasoning below stays as the record of why the bounty was chosen.

Decision: a chore done on time pays 1 point. An overdue chore pays 1 more for
each day it waited past due, up to 10, to whoever marks it done, even on
someone else's chore. It pays once per window. The chore row shows the bounty
when it is above 1.

Reason: a chore nobody wants gets easier to skip each day. A bounty makes it
more attractive each day instead.

## 2026-12-06 Count what got done, never what got missed

Decision: Cody shows totals that only go up, such as chores done this month and
in all. It never shows a streak, a missed count or a red overdue badge. A
person's first chore after 3 or more calendar days with none, in the family's
timezone, gets a "Welcome back" message. The message names the chore and says
nothing about the gap. A person's first chore ever is not a welcome back.

Reason: a broken streak makes people feel they failed, and some stop using the
app after one. The server decides a welcome back in `server/welcomeBack.ts`, so
every client shows the same rule and the client only displays it.

## 2026-12-06 Calendars reach Cody by opt-in

Decision: the family shares two calendars with Cody's Google account. A
dedicated "Cody" calendar is shared as "See all event details" and holds the
events Cody may read in full. The existing family calendar is shared as "See
only free/busy", so Cody sees a "Busy" block with a time and nothing else.
Neither share grants "Make changes". An event on any other calendar stays
hidden from Cody.

Reason: the family wants explicit control over which calendar details reach
Anthropic. Under this model, a person must choose the "Cody" calendar for an
event to reach Cody with its title, so a forgotten choice keeps the event
hidden. Free/busy keeps conflict checks working without titles. This refines
D19 and needs no code change, because `server/calendar.ts` already reads every
shared calendar and labels an event with no title as "Busy".

## 2026-12-05 Briefs are one Messages API call through the Anthropic API SDK

Decision: a brief is one request to the Messages API through
`@anthropic-ai/sdk`, with no tools and low effort. The server gathers the
facts, and the model only writes. `CODY_BRIEF_MODEL` picks the model and
defaults to `claude-sonnet-5-5`. `max_tokens` is 2,000, because thinking counts
toward it.

Reason: a brief needs no tools, so the Agent SDK's CLI subprocess buys nothing.
A model with no tools cannot change family data, and it sees only what
`server/briefs.ts` hands it, which never includes sensitive notes.

> **Amended 2026-12-12.** Each call now adds a row to `agent_runs`, so "What
> Cody costs" counts briefs. The Messages API reports tokens and not dollars, so
> the server works out the cost from prices in `shared/chatModels.ts`.

## 2026-12-05 Each brief is on, on demand, or off

Decision: `morningBrief` and `weeklyBrief` each take one of three values. "On"
writes the brief at the person's brief time and pushes its first sentence.
"Only when I ask" writes nothing on a schedule and puts a button on the
summary page. "Off" writes nothing and hides the card. A person may ask for 5
briefs a day. A scheduled brief that someone already asked for that day does
not run again.

Reason: the family asked for the choice. The daily cap bounds the spend on a
button that costs money every time it is pressed.

> **Superseded in part 2026-12-26.** The notification says only that the brief is ready. Each
> person picks the days and the times on the page "Your brief".

## 2026-12-05 Chat runs on the Agent SDK with Cody's tools only

> **Amended 2026-12-12.** The chat agent now has `WebSearch` too. Every other built-in tool stays off.

Decision: chat uses the Claude Agent SDK with every built-in tool off, no
settings files, a short system prompt of Cody's own and a subprocess
environment holding only the API key. Cody's tools call `repo.ts` and
`notes.ts`, as the person asking, via Cody. The default model is
`claude-sonnet-5-5`.

Reason: CLAUDE.md names the Agent SDK for Cody's agent. Its built-in tools
include a shell, which on the server could read `.env`. With them off, the
agent can reach family data only through the same guarded writes as the app.

## 2026-12-05 The conversation lives in SQLite, not in SDK session files

Decision: each question starts a fresh Agent SDK run with session persistence
off. The last 20 messages of the conversation go into the prompt. Messages are
stored in `chat_messages` after the never-store guard. They get no history
entries, because a message changes no family data. The changes Cody makes
through its tools are logged as usual.

Reason: SDK session files would be a second copy of family data, outside the
database, unguarded and left out of the backups. D15 keeps family data in one
file.

## 2026-12-03 Rebuild as a web app with a database

Decision: rebuild Cody as a TypeScript web app over one SQLite file. D14 to D20
in [ARCHITECTURE.md](ARCHITECTURE.md) record the parts. They supersede D8, D9
and D12, amend D10, D11 and D13, and defer D2 and D4.

Reason: the requirements were restated around a frontend people can edit
directly, a real database that is not GitHub, and phones as the only devices.
The markdown tree and the GitHub push answered the old requirements, not these.

## 2026-12-03 The app's toolchain

Decision: the app lives in `app/`. Node 24 runs the server's TypeScript
directly, with no build step. SQLite comes from Node's built-in `node:sqlite`.
Vite builds the frontend. Biome lints and formats. Vitest runs the tests.

Reason: no build step for the server means one less thing to break on the
rented server. The built-in SQLite needs no native module, so nothing compiles
on Windows during local development. Biome replaces two tools with one.

## 2026-12-03 Chores belong to areas, and areas have owners

Decision: an area such as the kitchen has an owner. Its chores go to the owner
unless a chore is pinned to someone else. Changing the owner moves every
unpinned chore at once.

Reason: owning a whole area is what works for this household today. The pin
keeps other methods possible, and later methods such as rotation can sit on the
same tables.

## 2026-09-09 Requirements restated, D6 and D7 superseded

Decision: four requirements replaced the vaguer "chief of staff" framing. A
hand-editable markdown memory, read-only Gmail and Calendar ingest, per-person
briefs on a cycle, and extensibility without redeploying. See
[ARCHITECTURE.md](ARCHITECTURE.md) for D8 to D13.

Reason: the memory format was the load-bearing detail and it had not been
settled. Once it became markdown files, Postgres, pgvector, Mongo, and LibreChat
all lost their reason to exist, and the stack went from five services to two.

## 2026-09-09 Routine last-run state lives outside the memory repo

Decision: `/srv/cody/state/routines.json`, not inside `memory/`.

Reason: the sweep runs every fifteen minutes. Writing a timestamp into the git
repo each time would produce 96 commits a day of machine noise and bury the
family's own edits in the history. The memory repo should read as a record of
what the household did, not what the scheduler did.

## 2026-09-09 A new routine does not fire immediately

Decision: a routine seen for the first time records the current time and waits
for its next scheduled slot.

Reason: without this, saving a `0 6 * * *` brief at 2 p.m. fires a morning brief
at 2 p.m., because the last scheduled time has technically passed. The first
run of a new routine at the wrong hour is a bad first impression and costs an
API call to produce something nobody wanted.

## 2026-09-08 Python toolchain

Decision: uv, hatchling, ruff, mypy strict, pytest. Python 3.12.

Reason: 3.12 is what Ubuntu Server 24.04 LTS ships, and D3 picks that OS, so
developing on the version the box runs removes a class of surprise at deploy
time. The rest is the ordinary current default and none of it is load-bearing.
mypy runs strict because the write path enforces a privacy rule, and a type
error there is a leak rather than a crash.

## 2026-09-08 Self-host the agent loop

Decision: the agent loop and its tool sandbox run on the box, driven by our
own scheduler.

Reason: the loop operates directly on family memory, and D1 and D7 exist to
keep that work in the house. Custody, not capability, decides this one, and it
is written down because the question will come back.

## 2026-09-08 Enforce the classification rule in code, not only in the prompt

Decision: every store write goes through `cody.classification.guard_write`,
which raises. A pattern scan runs on every write as a backstop.

Reason: section 03 of the plan says to enforce the rule in the write path so it
does not depend on a model following instructions. A guard that returns a
boolean can be ignored by forgetting to check it, so it raises instead.

## 2026-09-08 Keep the artifact HTML in the repo

Decision: keep `household-agent-server.html` alongside the markdown conversion.

Reason: the artifact renders the runbook with checkboxes that save progress, and
that is genuinely useful while working through the phases. The markdown is the
version that diffs and the version tooling can read.

## 2026-09-08 Split the plan into two documents

Decision: `PLAN.md` holds the decision record and runbook.
`THE-SHORT-VERSION.md` holds the family-facing explanation.

Reason: the artifact already treated them as two documents with separate
footers. They have different readers, and the short version is the one to hand
to someone who is deciding whether to say yes.

## 2026-09-08 Commit straight to main for now

Decision: no branches and no pull requests until the first real code lands.
Reason: the repo holds only planning documents. Review overhead buys nothing yet.
