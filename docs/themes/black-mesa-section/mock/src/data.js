// Invented people, chores and events. Nobody here is real.
export const people = { Alex: "#b8532b", Sam: "#2b6f94" };

// Each part of a home gets the room of the facility that does the same job.
export const areas = [
  { id: "yard", name: "Yard", room: "topside", who: "Alex" },
  { id: "living", name: "Living room", room: "control", who: "Alex" },
  { id: "kitchen", name: "Kitchen", room: "chamber", who: "Alex" },
  { id: "kids", name: "Kids' room", room: "biodome", who: "Sam" },
  { id: "laundry", name: "Laundry", room: "machines", who: "Sam" },
  { id: "bath", name: "Bathroom", room: "coolant", who: "Sam" },
  { id: "garage", name: "Garage", room: "motorpool", who: "Alex" },
  { id: "beds", name: "Bedrooms", room: "bunks", who: "Sam" },
  { id: "rest", name: "The rest", room: "archive", who: null },
];

export const chores = () => [
  { id: 1, title: "Run the dishwasher", area: "kitchen", who: "Alex", when: "every day", pts: 4, min: true, due: true, mine: 1 },
  { id: 7, title: "Put the toys away", area: "kids", who: "Alex", when: "every day", pts: 3, min: true, due: true, mine: 2 },
  { id: 2, title: "Wipe the counters", area: "kitchen", who: "Alex", when: "every day", pts: 3, due: true, mine: 3 },
  { id: 14, title: "Change the sheets", area: "beds", who: "Alex", when: "once a week", pts: 5, due: true, mine: 4 },
  { id: 15, title: "Return the library books", area: "rest", who: "Alex", when: "due Thursday", pts: 2, due: true, mine: 5 },
  { id: 17, title: "Water the pots", area: "yard", who: "Alex", when: "every 3 days or so", pts: 2, due: true, mine: 6 },
  { id: 4, title: "Make the packed lunches", area: "kitchen", who: "Sam", when: "school days", pts: 4, done: "Sam, 7:10 am" },
  { id: 3, title: "Clean out the fridge", area: "kitchen", who: "Alex", when: "every 2 weeks", pts: 6, next: "next on Monday" },
  { id: 5, title: "Clear the coffee table", area: "living", who: "Alex", when: "every day", pts: 2, done: "Alex, 7:25 am" },
  { id: 6, title: "Vacuum the rug", area: "living", who: "Sam", when: "once a week", pts: 5, next: "next on Saturday" },
  { id: 8, title: "Restock diapers", area: "kids", who: "Sam", when: "once a week", pts: 2, done: "Sam, 7:40 am" },
  { id: 9, title: "Run the washer", area: "laundry", who: "Sam", when: "twice a week", pts: 3, done: "Sam, 6:55 am" },
  { id: 10, title: "Fold and put away", area: "laundry", who: "Sam", when: "twice a week", pts: 5, due: true, on: "Sam" },
  { id: 11, title: "Wipe down the sink", area: "bath", who: "Sam", when: "every day", pts: 2, done: "Sam, 7:15 am" },
  { id: 12, title: "Scrub the tub", area: "bath", who: "Alex", when: "once a week", pts: 6, next: "next on Saturday" },
  { id: 13, title: "Flatten the boxes", area: "garage", who: "Alex", when: "once a week", pts: 3, done: "Alex, yesterday" },
  { id: 16, title: "Book the pet sitter", area: "rest", who: null, when: "due Friday", pts: 2, due: true, grab: true },
];

const cal = { Family: "#c2703a", School: "#4f8f5f", Work: "#4a86a8" };
const e = (time, title, name, where) => ({ time, title, cal: name, c: cal[name], where });
export const week = [
  { d: "Sun", n: 20, events: [e("9:30 am", "Swim lesson", "Family", "Until 10:15, town pool"), e("1:00 pm", "Lunch with the neighbors", "Family", "Their place, bring a salad")] },
  { d: "Mon", n: 21, events: [e("8:15 am", "Dentist, Sam", "Family", "Until 9:00")] },
  { d: "Tue", n: 22, today: true, events: [e("8:00 am", "Car in for tires", "Family", "Until 9:30, Alex drops it off"), e("12:30 pm", "Budget review", "Work", "Sam, until 1:30"), e("5:30 pm", "School concert", "School", "Until 6:45, doors at 5:15")] },
  { d: "Wed", n: 23, events: [e("12:00 pm", "School lets out early", "School", "Pick up at the side gate"), e("7:30 pm", "Book club", "Family", "Alex, at the library")] },
  { d: "Thu", n: 24, events: [e("3:00 pm", "Library closes early", "Family", "Books are due back today")] },
  { d: "Fri", n: 25, events: [e("All day", "Everyone home", "Family", "Nothing booked")] },
  { d: "Sat", n: 26, events: [] },
];
