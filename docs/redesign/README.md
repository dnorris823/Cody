# Three layouts for Cody

Mocks for Dominic to choose from. Nothing in `app/` has changed. The tag
`before-redesign` marks today's version.

Open [mocks.html](mocks.html) in a browser and tap through all three. It is one
file and loads nothing. Everyone and everything in it is invented.

## My pick

Days, with the Week page from Side by side in place of the top of House. From One
list, take the search box and put it over List.

Days answers the most before you touch anything. It also works for one person, and
Side by side doesn't. Side by side has the better picture of the split, so that is
the part worth taking.

## The three

<!-- three -->
- **Days.** You read it by day. One page runs from now to later, and each line already holds its answer. A tap unfolds a line where it is. Good at: Answers the most without a tap. Full-width rows, so long names fit. Works the same for one person, two or four. Weak at: The other person is one line until you unfold it. A busy evening pushes the week down.
- **Side by side.** You read it by person. Each of you has a side, tonight and on every day after. Events cross both sides, because Cody can't tell whose event is whose. Good at: The clearest view of who has what. The week board on a computer is the best of the three. Weak at: Half a phone is narrow, so long names wrap. For one person, half the page is empty. A third person needs a third side.
- **One list.** You read it by question. There are no pages. Every view is the same list cut another way, and one box finds, adds and asks Cody. Good at: The fastest list, and one tap to nearly anything. One box does three jobs. Weak at: The first screen shows less than half of what the other two show. There are no fixed places, so you have to know what to ask for.
<!-- end three -->

## The numbers

The same household ran in today's app and in the mocks: two adults, a baby, 12
areas, 35 chores and tasks, 22 more tasks in two plans, and a normal week of events.
The phone is 390 by 844. "Screens down" is how far you scroll to see all of the
answer.

<!-- numbers -->
|  | Today's app | Days | Side by side | One list |
| --- | --- | --- | --- | --- |
| Chores, tasks and events named on the first phone screen | 2 | 32 | 35 | 14 |
| The same on a computer, 1280 by 800 | 4 | 49 | 47 | 48 |
| Rows on the full list's first screen | 3 | 13 | 13 | 14 |
| Taps: What do I do now? | 0, then 3.2 screens down | 0 | 0 | 0 |
| Taps: What is happening Thursday? | 1, then 2.6 screens down | 0 | 0 | 1 |
| Taps: What is overdue? | No screen says it | 2 | 2 | 1 |
| Taps: What does the other person have tonight? | 1, then 0.3 screens down | 0 | 0 | 1 |
| Taps: What is left for the trip? | 3, then 0.6 screens down | 2 | 2 | 1 |
<!-- end numbers -->

On today's Chores page the late ones come first when you sort by due, but no row
says it is late. In Days and Side by side your own late chores take no taps. The 2
taps show everyone's.

### Checking the first measurements

Every page length and control count in the brief came out the same, within a tenth
of a screen. The control counts leave out the 6 in the bottom bar. One line was
wrong. The Areas tab, History and the Calendar's chips also remember their view, not
only the Chores page.

With this larger household today's app is longer still. Summary is 5.5 screens once
Getting started is hidden, and its first screen names one chore. Chores is 8.2
screens.

### Text size

Small text doesn't help. A row can't go under 44 pixels and stay easy to tap, so
Small shows the same number of rows as Usual. Large is worth having. The room came
from one-line rows and from fewer boxes.

## Four things to decide

<!-- decide -->
- **How late should show.** Earlier this month you decided that Cody never shows what got missed, and never says how late the other person's chores are. You also asked what is overdue. So your own rows say "since Mon", Sam's rows say nothing, and a Late view shows both. Is that the right line?
- **Plan tasks in the evening list.** Today a plan's tasks stay on the plan's card. In the mocks, one that is due by tonight joins your list, with the plan's name on it.
- **Now means due by tonight.** Today's Summary lists a task from the first day it can be done. In the mocks it waits on its due day. Alex's list goes from 11 to 7.
- **The line about evening the split.** "If Alex took Cat, it would be 52% and 48%" is new. It's in Side by side, on Week. Drop it if it feels like a nudge.
<!-- end decide -->

## What I'd merge or drop

<!-- merges -->
- **Merge the week calendar and the Family page's Tonight into the first screen.** They answer the two questions you ask first, and today each is a tab away.
- **Merge Add a chore, Add a task and Tell Cody into one Add.** The same thought goes into all three. "Every 14 days" or "by Friday" already says which one it is.
- **Merge the Cody buttons into one.** New plan, an offer's Yes and a pasted list still open Cody. They open the same sheet, already on that job.
- **Merge Me into the places it copies.** Its chores are a filter, and its totals are history.
- **Merge Low battery into a saved view.** It loses one thing. Today it turns itself off at midnight.
- **Drop the bars under Done this week.** The split shows who carries what. The counts move to the top of History.
- **Drop "Not done yet", the greeting and the line under each page title.** They take a line each and say what you know.
<!-- end merges -->

## Where each thing goes

<!-- homes -->
| Today | Days | Side by side | One list |
| --- | --- | --- | --- |
| Yours tonight | Top of Days | Your side | The Now view |
| Minimum evening | A line under those chores: "The rest can wait" | The same | The same |
| Just one, and the dice | "Pick one for me" by the list | The same | The same |
| Other person's evening | Sam's line, unfolds | Sam's side | The Sam view |
| Up for grabs | On its due day, and a line under the week | "Either of you", under both sides | A group in Now, and a view |
| Someone asks for a hand | A line under your list | Marked on their side | A line under your list |
| Ask for a hand, take it, give it back | Buttons on the chore: "Ask Sam", "Do it for Sam" | The same | The same |
| Briefs | First thing in Cody's sheet. The notification stays | The same | The same |
| Calendar, week | The days themselves | The day bands | Next 7 days |
| Calendar, month and the calendar chips | The Month link on Days | The Month link on Week | The house menu |
| Overlaps, holidays, no-school days | On the day, as today | The same | The same |
| Plans | Under the week, and a view each in List | Bands under the week, and a view each in List | A view each |
| Cody's plan offers | One line after the plans | The same | The same |
| Closing a plan | The plan's line asks, the day after it ends | The same | The same |
| Templates | House | Menu | Menu |
| All chores, filters, sorting | List tab. Filters in reach, views you can save | List tab, the same | Every view, the same filters |
| Low battery | The "Low energy" view | The same | The same |
| Add a chore, Add a task, Tell Cody | One Add button. Type a line, and it fills the fields. Paste many lines, and Cody sorts them | The same | The box, or the plus |
| A chore's page | A sheet on a phone, a side panel on a computer. Steps, waits, tags, changes and Remove are in it | The same | The same |
| Start, Stop, Join, Tidying now, 15-minute tidy | One strip at the top while something runs. Start is on the chore | The same | The same |
| Areas, owners, how fresh | House | Week, and the menu | Menu |
| The split | House | Week, with each day's load | The "Who does what" view |
| Chat, past chats, files, voice, model, style | Cody's sheet | The same | The same |
| Sunday reset | Cody's sheet, the Sunday notification, and with the rest of the house | The same | The same |
| Notes, tags, settings | House | Menu | Menu |
| History, undo, high fives, Recently | House | Menu | Menu |
| Getting started, and the sibling's set-up session | One line at the top until it's done | The same | The same |
| Me | Its chores are the "Mine" view. Profile goes to Settings, points to Perks, totals to History | The same | The same |
| Points and perks | Off: nothing shows. On: "+2" on each row, a sort by points, and Perks with the rest of the house | The same | The same |
| "Made with Cody" | Under the chore's name in its sheet | The same | The same |
| Done notice, surprises, welcome back, offline banner | As today | The same | The same |
<!-- end homes -->

## What it means for the themes

<!-- themes -->
- **All ten.** The mocks use only colors the themes already set. The real rows would keep today's class names, so the pen stroke, the stamp and the sprout still land on them.
- **Black Mesa and Jet Age, the first versions.** They restyle today's cards and rows in about 150 and 100 lines of CSS. Each needs a pass, whichever layout you pick.
- **Black Mesa v2 and Jet Age v2 with Days.** Least work. Both have a Summary of their own at the same address, so they keep running as they are until each gets the week lines. Their chore rows are full width, and so are these. The tram stays on the month page.
- **The same two with Side by side.** Their breaker and split-flap rows can't fit half a phone. Both would need a narrow row, or would fall back to the plain one.
- **The same two with One list.** Most work. Both frames are built around a row of page keys, and this has no pages.
<!-- end themes -->

## Building and measuring

`src/household.js` holds the invented household. `src/model.js` holds the rules for
what is due, copied from the app and checked against it.

```sh
# in app/
npm install
npm run build

# in docs/redesign/
node build.mjs                                   # writes mocks.html and the tables above
node measure/seed.mjs ../../app house.db         # today's app, same household
PRETEND_NOW=2027-04-13T17:40:00-07:00 node measure/serve.mjs ../../app house.db 8941
node measure/check-model.mjs 8941                # the mocks and the app agree
node measure/measure.mjs 8941 <path to playwright-core>
```

Playwright isn't a dependency of this repo, so install `playwright-core` somewhere
else and pass its path. It uses the Chrome on your computer. Don't commit
`house.db`.
