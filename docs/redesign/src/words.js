// The comparison, once. The Compare page draws it, and build.mjs writes the
// tables in README.md from it, so the two can't drift apart. The numbers come
// from measure/results.json.

export const DIRECTIONS = [
  ["a", "Days", "You read it by day. One page runs from now to later, and each line already holds its answer. A tap unfolds a line where it is."],
  ["b", "Side by side", "You read it by person. Each of you has a side, tonight and on every day after. Events cross both sides, because Cody can't tell whose event is whose."],
  ["c", "One list", "You read it by question. There are no pages. Every view is the same list cut another way, and one box finds, adds and asks Cody."],
];

export const QUESTIONS = [
  ["now", "What do I do now?"],
  ["thursday", "What is happening Thursday?"],
  ["late", "What is overdue?"],
  ["them", "What does the other person have tonight?"],
  ["trip", "What is left for the trip?"],
];

export const GOOD = [
  ["Days", "Answers the most without a tap. Full-width rows, so long names fit. Works the same for one person, two or four.", "The other person is one line until you unfold it. A busy evening pushes the week down."],
  ["Side by side", "The clearest view of who has what. The week board on a computer is the best of the three.", "Half a phone is narrow, so long names wrap. For one person, half the page is empty. A third person needs a third side."],
  ["One list", "The fastest list, and one tap to nearly anything. One box does three jobs.", "The first screen shows less than half of what the other two show. There are no fixed places, so you have to know what to ask for."],
];

/** Every feature today, and where it goes: [feature, Days, Side by side, One list], or one text for all three. */
export const HOMES_TABLE = [
  ["Yours tonight", "Top of Days", "Your side", "The Now view"],
  ["Minimum evening", "A line under those chores: \"The rest can wait\""],
  ["Just one, and the dice", "\"Pick one for me\" by the list"],
  ["Other person's evening", "Sam's line, unfolds", "Sam's side", "The Sam view"],
  ["Up for grabs", "On its due day, and a line under the week", "\"Either of you\", under both sides", "A group in Now, and a view"],
  ["Someone asks for a hand", "A line under your list", "Marked on their side", "A line under your list"],
  ["Ask for a hand, take it, give it back", "Buttons on the chore: \"Ask Sam\", \"Do it for Sam\""],
  ["Briefs", "First thing in Cody's sheet. The notification stays"],
  ["Calendar, week", "The days themselves", "The day bands", "Next 7 days"],
  ["Calendar, month and the calendar chips", "The Month link on Days", "The Month link on Week", "The house menu"],
  ["Overlaps, holidays, no-school days", "On the day, as today"],
  ["Plans", "Under the week, and a view each in List", "Bands under the week, and a view each in List", "A view each"],
  ["Cody's plan offers", "One line after the plans"],
  ["Closing a plan", "The plan's line asks, the day after it ends"],
  ["Templates", "House", "Menu", "Menu"],
  ["All chores, filters, sorting", "List tab. Filters in reach, views you can save", "List tab, the same", "Every view, the same filters"],
  ["Low battery", "The \"Low energy\" view"],
  ["Add a chore, Add a task, Tell Cody", "One Add button. Type a line, and it fills the fields. Paste many lines, and Cody sorts them", "The same", "The box, or the plus"],
  ["A chore's page", "A sheet on a phone, a side panel on a computer. Steps, waits, tags, changes and Remove are in it"],
  ["Start, Stop, Join, Tidying now, 15-minute tidy", "One strip at the top while something runs. Start is on the chore"],
  ["Areas, owners, how fresh", "House", "Week, and the menu", "Menu"],
  ["The split", "House", "Week, with each day's load", "The \"Who does what\" view"],
  ["Chat, past chats, files, voice, model, style", "Cody's sheet"],
  ["Sunday reset", "Cody's sheet, the Sunday notification, and with the rest of the house"],
  ["Notes, tags, settings", "House", "Menu", "Menu"],
  ["History, undo, high fives, Recently", "House", "Menu", "Menu"],
  ["Getting started, and the sibling's set-up session", "One line at the top until it's done"],
  ["Me", "Its chores are the \"Mine\" view. Profile goes to Settings, points to Perks, totals to History"],
  ["Points and perks", "Off: nothing shows. On: \"+2\" on each row, a sort by points, and Perks with the rest of the house"],
  ["\"Made with Cody\"", "Under the chore's name in its sheet"],
  ["Done notice, surprises, welcome back, offline banner", "As today"],
];

export const MERGES = [
  ["Merge the week calendar and the Family page's Tonight into the first screen", "They answer the two questions you ask first, and today each is a tab away."],
  ["Merge Add a chore, Add a task and Tell Cody into one Add", "The same thought goes into all three. \"Every 14 days\" or \"by Friday\" already says which one it is."],
  ["Merge the Cody buttons into one", "New plan, an offer's Yes and a pasted list still open Cody. They open the same sheet, already on that job."],
  ["Merge Me into the places it copies", "Its chores are a filter, and its totals are history."],
  ["Merge Low battery into a saved view", "It loses one thing. Today it turns itself off at midnight."],
  ["Drop the bars under Done this week", "The split shows who carries what. The counts move to the top of History."],
  ["Drop \"Not done yet\", the greeting and the line under each page title", "They take a line each and say what you know."],
];

export const THEMES = [
  ["All ten", "The mocks use only colors the themes already set. The real rows would keep today's class names, so the pen stroke, the stamp and the sprout still land on them."],
  ["Black Mesa and Jet Age, the first versions", "They restyle today's cards and rows in about 150 and 100 lines of CSS. Each needs a pass, whichever layout you pick."],
  ["Black Mesa v2 and Jet Age v2 with Days", "Least work. Both have a Summary of their own at the same address, so they keep running as they are until each gets the week lines. Their chore rows are full width, and so are these. The tram stays on the month page."],
  ["The same two with Side by side", "Their breaker and split-flap rows can't fit half a phone. Both would need a narrow row, or would fall back to the plain one."],
  ["The same two with One list", "Most work. Both frames are built around a row of page keys, and this has no pages."],
];

export const DECIDE = [
  ["How late should show", "Earlier this month you decided that Cody never shows what got missed, and never says how late the other person's chores are. You also asked what is overdue. So your own rows say \"since Mon\", Sam's rows say nothing, and a Late view shows both. Is that the right line?"],
  ["Plan tasks in the evening list", "Today a plan's tasks stay on the plan's card. In the mocks, one that is due by tonight joins your list, with the plan's name on it."],
  ["Now means due by tonight", "Today's Summary lists a task from the first day it can be done. In the mocks it waits on its due day. Alex's list goes from 11 to 7."],
  ["The line about evening the split", "\"If Alex took Cat, it would be 52% and 48%\" is new. It's in Side by side, on Week. Drop it if it feels like a nudge."],
];
