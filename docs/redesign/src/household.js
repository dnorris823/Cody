// One invented household. The mock draws it, and measure/seed.mjs puts the same
// one into today's app, so the two can be compared. Nobody here is real.
//
// `ago` is how many days ago a chore was last done. Plan tasks count their due day
// from the event, as they do in the app. Four fields are new ideas that today's app
// doesn't have, and seed.mjs leaves them out: `turns`, `either`, `slips`, and TIMES.
// `made` marks what Cody made that nobody has checked yet.

export const TODAY = "2027-04-13"; // a Tuesday
export const NOW = "2027-04-13T17:40:00-07:00";
export const TIMEZONE = "America/Los_Angeles";

export const PEOPLE = [
  { id: 1, name: "Alex", color: "#e4572e" },
  { id: 2, name: "Sam", color: "#2e86ab" },
];
const ALEX = 1;
const SAM = 2;

export const AREAS = [
  { id: 1, name: "Kitchen", owner: ALEX, about: "Counters, dishes, fridge and floor" },
  { id: 2, name: "Nursery", owner: SAM, about: "Bottles, diapers and the crib" },
  { id: 3, name: "Laundry", owner: SAM, about: "Wash, fold and put away" },
  { id: 4, name: "Bedroom", owner: SAM, about: "" },
  { id: 5, name: "Bathrooms", owner: ALEX, about: "Upstairs and the small one" },
  { id: 6, name: "Living room", owner: SAM, about: "" },
  { id: 7, name: "Yard", owner: ALEX, about: "Lawn, plants and the shed" },
  { id: 8, name: "Bins", owner: ALEX, about: "Trash Tuesday, recycling Wednesday" },
  { id: 9, name: "Car", owner: ALEX, about: "" },
  { id: 10, name: "Cat", owner: SAM, about: "Food, litter and brushing" },
  { id: 11, name: "Paperwork", owner: ALEX, about: "Bills and renewals" },
  { id: 12, name: "Groceries", owner: SAM, about: "Meals and the weekly order" },
];

export const TAGS = [
  { id: "min", name: "Minimum", color: "#2a3fa0" },
  { id: "out", name: "Outside", color: "#3f8f5a" },
  { id: "yuck", name: "Nobody's favorite", color: "#c9a227" },
];

// Repeating chores. `who` is set only when it isn't the area's owner.
export const CHORES = [
  { id: 1, title: "Run the dishwasher", area: 1, every: "daily", ago: 1, min: 5, energy: "low", tags: ["min"], first: "Open the dishwasher" },
  { id: 2, title: "Wipe the counters", area: 1, every: "daily", ago: 1, min: 5, energy: "low", tags: [] },
  { id: 3, title: "Clean out the fridge", made: true, area: 1, every: 30, ago: 12, min: 25, energy: "medium", tags: ["yuck"], steps: ["Take everything out", "Wipe the shelves", "Put back what's still good"] },
  { id: 4, title: "Mop the kitchen floor", area: 1, every: "weekly", ago: 8, min: 20, energy: "medium", tags: [], first: "Move the chairs", steps: ["Move the chairs", "Sweep", "Mop", "Put the chairs back"] },
  { id: 5, title: "Wash the bottles", area: 2, every: "daily", ago: 1, min: 10, energy: "low", tags: ["min"] },
  { id: 6, title: "Restock the diapers", area: 2, every: "weekly", weekday: 4, ago: 5, min: 5, energy: "low", tags: [] },
  { id: 7, title: "Wash the crib sheets", area: 2, every: "weekly", ago: 5, min: 15, energy: "medium", tags: [] },
  { id: 8, title: "Trim Juno's nails", area: 2, every: "weekly", ago: 7, min: 5, energy: "low", tags: [], flexible: true },
  { id: 9, title: "Run the washer", area: 3, who: ALEX, every: 2, ago: 2, min: 5, energy: "low", tags: [] },
  { id: 10, title: "Fold and put away", area: 3, every: 2, ago: 2, min: 20, energy: "low", tags: [], waits: [9] },
  { id: 11, title: "Change our sheets", area: 4, every: "weekly", weekday: 6, ago: 3, min: 15, energy: "medium", tags: [] },
  { id: 12, title: "Scrub the toilets", made: true, area: 5, every: "weekly", weekday: 5, ago: 4, min: 10, energy: "medium", tags: ["yuck"] },
  { id: 13, title: "Clean the shower", area: 5, every: 14, ago: 10, min: 25, energy: "high", tags: ["yuck"] },
  { id: 14, title: "Pick up the toys", area: 6, every: "daily", ago: 1, min: 10, energy: "low", tags: [] },
  { id: 15, title: "Vacuum the living room", area: 6, who: ALEX, every: 3, ago: 2, min: 20, energy: "medium", tags: [], flexible: true },
  { id: 16, title: "Dust the shelves", made: true, slips: 3, area: 6, every: 14, ago: 16, min: 15, energy: "medium", tags: [] },
  { id: 17, title: "Mow the lawn", area: 7, every: "weekly", ago: 3, min: 45, energy: "high", tags: ["out"], season: ["04-01", "10-31"] },
  { id: 18, title: "Water the plants", either: true, area: 7, every: 3, ago: 0, min: 5, energy: "low", tags: ["out"], flexible: true },
  { id: 19, title: "Take out the trash", area: 8, every: "weekly", weekday: 2, ago: 7, min: 5, energy: "low", tags: ["min"], turns: true },
  { id: 20, title: "Put out the recycling", area: 8, every: "weekly", weekday: 3, ago: 6, min: 5, energy: "low", tags: [] },
  { id: 21, title: "Check the tire pressure", made: true, area: 9, every: 30, ago: 20, min: 10, energy: "medium", tags: ["out"] },
  { id: 22, title: "Feed the cat", area: 10, every: "daily", ago: 0, min: 5, energy: "low", tags: ["min"] },
  { id: 23, title: "Scoop the litter", area: 10, every: 2, ago: 2, min: 5, energy: "low", tags: ["yuck"] },
  { id: 24, title: "Brush the cat", made: true, area: 10, every: "weekly", ago: 4, min: 5, energy: "low", tags: [], flexible: true },
  { id: 25, title: "Pay the daycare invoice", area: 11, every: "weekly", weekday: 5, ago: 4, min: 5, energy: "low", tags: [] },
  { id: 26, title: "Order the groceries", area: 12, every: "weekly", weekday: 3, ago: 6, min: 15, energy: "medium", tags: [] },
  { id: 27, title: "Plan the week's meals", area: 12, every: "weekly", weekday: 0, ago: 2, min: 15, energy: "medium", tags: [] },
];

// Tasks, done once. `due` and `from` count days from today.
export const TASKS = [
  { id: 28, title: "Return the library books", area: null, who: ALEX, due: 2, min: 10, energy: "low", tags: [] },
  { id: 29, title: "Fix the cabinet door", slips: 3, area: 1, added: -6, min: 20, energy: "medium", tags: [], first: "Find the small screwdriver" },
  { id: 30, title: "Book the pet sitter", area: null, due: 3, min: 10, energy: "low", tags: [] },
  { id: 31, title: "Book Juno's one-year checkup", area: null, who: SAM, due: 1, min: 5, energy: "low", tags: [] },
  { id: 32, title: "Renew the car registration", area: 9, due: 7, min: 10, energy: "medium", tags: [] },
  { id: 33, title: "Buy sunscreen", area: null, who: SAM, from: 21, due: 35, min: 5, energy: "low", tags: [] },
  { id: 34, title: "Send the thank-you cards", area: null, who: SAM, due: 5, min: 15, energy: "low", tags: [] },
  { id: 35, title: "Hang the baby gate", area: 2, who: ALEX, due: 4, min: 30, energy: "high", tags: [] },
];

export const PLANS = [
  {
    id: 1,
    title: "Juno turns 1",
    kind: "birthday",
    on: 11,
    ends: 11,
    tasks: [
      { id: 36, title: "Pick the day", due: -20, done: SAM, min: 5 },
      { id: 37, title: "Book the picnic shelter", due: -15, done: ALEX, min: 10 },
      { id: 38, title: "Send the invitations", due: -10, who: SAM, min: 15 },
      { id: 39, title: "Ask Grandma to bring chairs", due: -7, who: SAM, min: 5 },
      { id: 40, title: "Buy the decorations", due: -5, who: ALEX, min: 20 },
      { id: 41, title: "Order the cake", due: -4, min: 10 },
      { id: 42, title: "Wrap the presents", due: -2, min: 20 },
      { id: 43, title: "Charge the camera", due: -1, min: 5 },
      { id: 44, title: "Pack the picnic things", due: 0, show: 1, min: 30 },
      { id: 45, title: "Send the thank-you notes", due: 5, show: 3, min: 20 },
    ],
  },
  {
    id: 2,
    title: "Beach trip",
    kind: "trip",
    on: 24,
    ends: 27,
    tasks: [
      { id: 46, title: "Pick the dates", due: -40, done: SAM, min: 10 },
      { id: 47, title: "Book the cabin", due: -35, done: ALEX, min: 20 },
      { id: 48, title: "Book the train", due: -25, who: ALEX, min: 15 },
      { id: 49, title: "Find someone to feed the cat", due: -21, min: 10 },
      { id: 50, title: "Reserve a travel crib", due: -14, who: SAM, min: 10 },
      { id: 51, title: "Check the car seat rules on the train", due: -14, min: 10, waits: [48] },
      { id: 52, title: "Buy swim diapers", due: -7, min: 5 },
      { id: 53, title: "Wash the beach towels", due: -4, min: 10 },
      { id: 54, title: "Pack for Juno", due: -1, who: SAM, show: 3, min: 30 },
      { id: 55, title: "Pack snacks for the train", due: -1, show: 3, min: 15, waits: [48] },
      { id: 56, title: "Take out the trash and lock up", due: 0, show: 1, min: 10 },
      { id: 57, title: "Unpack and start the laundry", due: 4, show: 1, min: 30 },
    ],
  },
];

export const CALENDARS = [
  { id: "home", name: "Home", color: "#5b7fc7" },
  { id: "daycare", name: "Daycare", color: "#4f8a3c" },
  { id: "noschool", name: "No school", color: "#8a8f98" },
];

// The minutes each person has for the house, Sunday first. They set it themselves.
export const TIMES = {
  [ALEX]: [60, 30, 30, 30, 20, 20, 90],
  [SAM]: [45, 25, 25, 25, 25, 15, 60],
};

// Events. `day` counts from today. Two of them overlap on Thursday.
export const EVENTS = [
  { id: "e1", cal: "home", title: "Lunch with Priya", day: 0, at: "12:00", to: "13:00" },
  { id: "e2", cal: "home", title: "Swim class", day: 0, at: "18:30", to: "19:15", where: "The pool on Fifth" },
  { id: "e3", cal: "home", title: "Book club", day: 0, at: "20:00", to: "21:30" },
  { id: "e4", cal: "home", title: "Car service", day: 1, at: "08:30", to: "09:30" },
  { id: "e5", cal: "home", title: "Baby group", day: 1, at: "10:00", to: "11:30" },
  { id: "e6", cal: "home", title: "Dentist", day: 2, at: "15:40", to: "16:20" },
  { id: "e7", cal: "daycare", title: "Parent and teacher chat", day: 2, at: "16:00", to: "16:30" },
  { id: "e8", cal: "noschool", title: "Daycare closed", day: 3, label: true },
  { id: "e9", cal: "home", title: "Grandma visits", day: 3, at: "10:30", to: "14:00" },
  { id: "e10", cal: "home", title: "Farmers market", day: 4, at: "09:00", to: "10:30" },
  { id: "e11", cal: "home", title: "Playdate with Theo", day: 4, at: "14:00", to: "16:00" },
  { id: "e12", cal: "home", title: "Brunch at the Okafors'", day: 5, at: "11:00", to: "13:00" },
  { id: "e13", cal: "home", title: "Plumber", day: 6, at: "09:00", to: "10:00" },
  { id: "e14", cal: "home", title: "Swim class", day: 7, at: "18:30", to: "19:15", where: "The pool on Fifth" },
  { id: "e15", cal: "home", title: "Juno's birthday picnic", day: 11, at: "13:00", to: "16:00" },
  { id: "e16", cal: "home", title: "Beach trip", day: 24, days: 4 },
  { id: "e17", cal: "home", title: "Weekend at the lake", day: 39, days: 2 },
];

// Cody spotted the lake weekend. Sam asked Alex for a hand with the litter.
export const OFFER = { event: "e17", kind: "trip" };
export const ASK = { chore: 23, from: SAM, to: ALEX };

// What Cody finds when someone uses Tell Cody in the mock.
export const TOLD = {
  said: "ok so the garage is a mess, somebody should sweep it every couple weeks. the bikes need to go up on the wall before summer. the kettle needs descaling I guess once a month, and the stroller cover hasn't been washed since fall. furnace filter is 16 by 25 if I ever forget",
  area: "Garage",
  chores: [
    { title: "Sweep the garage", every: 14, min: 15, energy: "medium", place: "Garage", guess: "Guessed: Alex does it" },
    { title: "Hang the bikes on the wall", every: "once", due: 45, min: 60, energy: "high", place: "Garage", guess: "Guessed: by the end of May" },
    { title: "Descale the kettle", every: 30, min: 10, energy: "low", place: "Kitchen", guess: "" },
    { title: "Wash the stroller cover", every: 30, min: 15, energy: "medium", place: "Nursery", guess: "Guessed: every month" },
  ],
  note: "Furnace filter: 16 by 25",
};

export const BRIEF =
  "Swim class is at 6:30 tonight, and book club is at 8. Trash goes out before bed. " +
  "Thursday has two things at once: the dentist at 3:40 and the teacher chat at 4. " +
  "The train for the beach trip isn't booked yet.";
