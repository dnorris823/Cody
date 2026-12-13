// The six plan templates every household starts with (issue 203). They are plain
// and invented, and a person can change or delete them.
//
// A migration in db.ts writes these once. Never change them here: a household that
// has run the migration would keep the old ones. Add a migration instead.

import type { PlanKind } from "../shared/types.ts";

interface StarterTask {
  title: string;
  /** Days from the event's first day, or from its last for a task after it. */
  day: number;
  /** Days early to show it. 7 unless set. */
  show?: number;
  minutes?: number;
  steps?: string[];
  /** Titles of the tasks it waits for. */
  after?: string[];
}

const STARTERS: Array<{ title: string; kind: PlanKind; tasks: StarterTask[] }> = [
  {
    title: "Trip",
    kind: "trip",
    tasks: [
      { title: "Book the travel", day: -35, show: 14, minutes: 45 },
      { title: "Book the place to stay", day: -35, show: 14, minutes: 45 },
      { title: "Find someone to look after the pets", day: -21, minutes: 15 },
      {
        title: "Check everyone's travel documents",
        day: -14,
        minutes: 15,
        after: ["Book the travel"],
      },
      { title: "Ask a neighbor to collect the mail", day: -7, minutes: 5 },
      { title: "Wash the clothes for the trip", day: -4, show: 3 },
      {
        title: "Pack the clothes",
        day: -2,
        show: 2,
        minutes: 60,
        after: ["Wash the clothes for the trip"],
      },
      {
        title: "Pack the toiletries and medicines",
        day: -2,
        show: 2,
        minutes: 20,
        steps: ["Toothbrushes", "Medicines", "Sunscreen", "Plug adapters and chargers"],
      },
      { title: "Pack snacks and things to do on the way", day: -2, show: 2, minutes: 20 },
      { title: "Check in online", day: -1, show: 1, minutes: 10, after: ["Book the travel"] },
      { title: "Clear out the fridge", day: -1, show: 2, minutes: 15 },
      { title: "Take out the trash and lock up", day: 0, show: 1, minutes: 10 },
      { title: "Unpack and start the laundry", day: 1, show: 1 },
    ],
  },
  {
    title: "Birthday",
    kind: "birthday",
    tasks: [
      { title: "Make the guest list", day: -35, minutes: 15 },
      {
        title: "Send the invitations",
        day: -28,
        minutes: 30,
        after: ["Make the guest list"],
      },
      { title: "Order the cake", day: -14, minutes: 15 },
      { title: "Plan the games", day: -14, minutes: 30 },
      { title: "Buy and wrap the present", day: -10, show: 14 },
      {
        title: "Follow up on missing replies",
        day: -10,
        minutes: 15,
        after: ["Send the invitations"],
      },
      { title: "Buy the decorations and party bags", day: -7, minutes: 45 },
      {
        title: "Buy the food and drinks",
        day: -2,
        show: 3,
        minutes: 60,
        after: ["Follow up on missing replies"],
      },
      { title: "Pick up the cake", day: -1, show: 1, after: ["Order the cake"] },
      { title: "Clean the rooms for the party", day: -1, show: 2, minutes: 60 },
      {
        title: "Set up the decorations and the food table",
        day: 0,
        show: 1,
        minutes: 45,
        after: ["Buy the decorations and party bags"],
      },
      { title: "Clean up after the party", day: 1, show: 1, minutes: 45 },
    ],
  },
  {
    title: "Holiday",
    kind: "holiday",
    tasks: [
      { title: "Settle who is coming", day: -28, minutes: 15 },
      { title: "Make the gift list", day: -28, show: 14, minutes: 20 },
      { title: "Buy the gifts", day: -14, show: 14, after: ["Make the gift list"] },
      { title: "Plan the meals", day: -14, minutes: 30, after: ["Settle who is coming"] },
      { title: "Put up the decorations", day: -10, minutes: 90 },
      {
        title: "Order the food that needs ordering",
        day: -10,
        minutes: 15,
        after: ["Plan the meals"],
      },
      { title: "Wrap the gifts", day: -3, minutes: 60, after: ["Buy the gifts"] },
      { title: "Buy the groceries", day: -3, show: 3, minutes: 60, after: ["Plan the meals"] },
      { title: "Clean the house", day: -2, show: 3, minutes: 90 },
      {
        title: "Cook what can be made ahead",
        day: -1,
        show: 2,
        minutes: 90,
        after: ["Buy the groceries"],
      },
      { title: "Set the table", day: 0, show: 1, minutes: 15 },
      { title: "Take down the decorations", day: 7, minutes: 60 },
    ],
  },
  {
    title: "Visitors",
    kind: "visitors",
    tasks: [
      { title: "Ask what they can't eat", day: -14, minutes: 5 },
      { title: "Check when and how they arrive", day: -7, minutes: 5 },
      { title: "Plan the meals", day: -6, minutes: 20, after: ["Ask what they can't eat"] },
      { title: "Wash the guest bedding and towels", day: -3, show: 4 },
      { title: "Buy the groceries", day: -2, show: 3, minutes: 60, after: ["Plan the meals"] },
      { title: "Clean the guest room and bathroom", day: -2, show: 3, minutes: 45 },
      {
        title: "Make up the guest bed",
        day: -1,
        show: 2,
        minutes: 10,
        after: ["Wash the guest bedding and towels"],
      },
      { title: "Tidy the living room and the entrance", day: -1, show: 2, minutes: 20 },
      { title: "Strip the guest bed and start the laundry", day: 1, show: 1, minutes: 15 },
    ],
  },
  {
    title: "Start of school",
    kind: "school",
    tasks: [
      { title: "Fill in the school forms", day: -28, show: 14, minutes: 30 },
      { title: "Find the school's supply list", day: -21, minutes: 10 },
      { title: "Try on last year's clothes and shoes", day: -21, minutes: 30 },
      {
        title: "Buy the clothes and shoes",
        day: -14,
        minutes: 90,
        after: ["Try on last year's clothes and shoes"],
      },
      {
        title: "Buy the school supplies",
        day: -14,
        minutes: 60,
        after: ["Find the school's supply list"],
      },
      { title: "Put the school dates on the calendar", day: -10, minutes: 20 },
      { title: "Agree who does drop-off and pickup", day: -7, minutes: 15 },
      { title: "Start school bedtimes", day: -7, show: 3 },
      {
        title: "Label the clothes, bags and bottles",
        day: -4,
        minutes: 30,
        after: ["Buy the clothes and shoes", "Buy the school supplies"],
      },
      { title: "Plan the first week's lunches", day: -3, show: 4, minutes: 20 },
      {
        title: "Pack the school bag",
        day: -1,
        show: 2,
        minutes: 15,
        after: ["Label the clothes, bags and bottles"],
      },
      { title: "Lay out the clothes for the first day", day: -1, show: 1, minutes: 5 },
    ],
  },
  {
    title: "End of school",
    kind: "school",
    tasks: [
      { title: "Book care or camps for the break", day: -42, show: 21, minutes: 60 },
      { title: "Put the last week's events on the calendar", day: -21, minutes: 15 },
      { title: "Get thank-you gifts for the teachers", day: -10, minutes: 45 },
      { title: "Return library books and borrowed things", day: -7, minutes: 20 },
      { title: "Plan the first week at home", day: -7, minutes: 30 },
      { title: "Check the lost and found", day: -3, show: 4, minutes: 10 },
      { title: "Bring home the artwork and supplies", day: 0, show: 2 },
      { title: "Empty and wash the school bag", day: 1, show: 1, minutes: 15 },
      { title: "Sort the schoolwork and keep the best", day: 7, minutes: 30 },
      { title: "Put the first day back on the calendar", day: 7, minutes: 5 },
    ],
  },
];

const text = (value: string) => `'${value.replaceAll("'", "''")}'`;
const json = (value: unknown) => text(JSON.stringify(value));

/** The INSERT statements for the migration that adds templates. */
export function starterTemplatesSql(): string {
  return STARTERS.map(({ title, kind, tasks }, i) => {
    const place = (name: string) => {
      const at = tasks.findIndex((t) => t.title === name);
      if (at < 0) throw new Error(`${title}: no task called "${name}"`);
      return at;
    };
    const rows = tasks.map((task, position) =>
      [
        i + 1,
        position,
        text(task.title),
        task.day,
        task.day > 0 ? 1 : 0,
        task.show ?? 7,
        task.minutes ?? "NULL",
        json(task.steps ?? []),
        json((task.after ?? []).map(place)),
      ].join(", "),
    );
    return `
      INSERT INTO plan_templates (id, title, kind, created_at)
        VALUES (${i + 1}, ${text(title)}, ${text(kind)}, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
      INSERT INTO plan_template_tasks
        (template_id, position, title, due_offset, from_end, show_days, estimate_minutes, steps, waits_for)
        VALUES (${rows.join("), (")});`;
  }).join("\n");
}
