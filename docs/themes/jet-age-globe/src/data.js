// An invented family. Nothing here is real.

const PEOPLE = [
  { id: "alex", name: "Alex", colour: "#e4572e" },
  { id: "sam", name: "Sam", colour: "#2e86ab" },
  { id: "juno", name: "Juno", colour: "#7a9e2f" },
];
const ME = "alex";

const AREAS = [
  { id: 1, name: "Kitchen", owner: "alex", health: 0.72 },
  { id: 2, name: "Laundry", owner: "sam", health: 0.46 },
  { id: 3, name: "Nursery", owner: "sam", health: 0.88 },
  { id: 4, name: "Garage", owner: "alex", health: 0.31 },
  { id: 5, name: "Yard", owner: "juno", health: 0.64 },
];

const chore = (id, title, areaId, who, often, points, more = {}) => ({
  id,
  title,
  areaId,
  who,
  often,
  points,
  due: false,
  minutes: 10,
  last: "3 days ago by Sam",
  ...more,
});

const CHORES = [
  chore(1, "Run the dishwasher", 1, "alex", "daily", 4, { due: true, minimum: true, minutes: 5, step: "clear the sink into the bottom rack", last: "yesterday by Juno" }),
  chore(2, "Wash bottles", 1, "alex", "daily", 4, { due: true, minimum: true, minutes: 10, step: "fill the basin with hot water", last: "yesterday by you" }),
  chore(3, "Wipe the counters", 1, "alex", "daily", 3, { minutes: 5, last: "yesterday by you" }),
  chore(4, "Run the washer", 2, "sam", "every Tuesday", 3, { due: true, minutes: 40 }),
  chore(5, "Fold and put away", 2, "sam", "weekly", 5, { minutes: 25, waits: "Run the washer" }),
  chore(6, "Change the sheets", 2, "alex", "weekly", 5, { due: true, minutes: 20, late: true, step: "strip the big bed", last: "9 days ago by you" }),
  chore(7, "Restock diapers", 3, "sam", "weekly", 2, { minutes: 5 }),
  chore(8, "Tidy the toys", 3, "juno", "daily", 2, { due: true, minutes: 10, last: "yesterday by Juno" }),
  chore(9, "Water the plants", 5, "juno", "every 3 days or so", 3, { due: true, minutes: 10 }),
  chore(10, "Scrub the trash can", 4, "alex", "monthly", 6, { minutes: 15, last: "3 weeks ago by Sam" }),
  chore(11, "Return the library books", null, "alex", "due Thursday", 2, { due: true, task: true, minutes: 20, step: "put them by the front door", last: null }),
  chore(12, "Book the pet sitter", null, null, "due Friday", 2, { due: true, task: true, minutes: 10, last: null }),
  chore(13, "Take out the recycling", 4, "alex", "every Monday", 3, { minutes: 5, last: "yesterday by you" }),
  chore(14, "Rake the leaves", 5, "juno", "weekly", 5, { minutes: 30 }),
  chore(15, "Clean the bathtub", 3, "sam", "weekly", 4, { minutes: 15 }),
];

/** What the family did this week, oldest first. Each person's plane flies from one to the next. */
const LOG = [
  ["sam", 7, "Monday, 7:40"],
  ["alex", 13, "Monday, 7:55"],
  ["juno", 14, "Monday, 16:20"],
  ["alex", 3, "Monday, 19:10"],
  ["juno", 8, "Monday, 19:30"],
  ["sam", 15, "Monday, 20:05"],
  ["alex", 2, "Monday, 20:15"],
  ["juno", 1, "Monday, 20:40"],
].map(([by, id, at]) => ({ by, id, at, today: false }));

const PLAN = {
  title: "Beach trip",
  days: 16,
  legs: [
    ["Pick the dates", true],
    ["Book the train", false],
    ["Check travel documents", false],
    ["Feed the cat", false],
    ["Pack snacks", false],
  ],
  done: 1,
  total: 10,
};
