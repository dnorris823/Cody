// The questions Cody asks each new person on the Notes page.
//
// The answers become one ordinary note about that person, so they read and
// change it like any other note. To add a question, add an entry here. Old
// answers stay as they were written.

export interface Question {
  id: string;
  ask: string;
  /** Why Cody wants to know, shown under the question. */
  why: string;
  placeholder?: string;
  /** Pick-one answers. A question with choices has no free text. */
  choices?: readonly string[];
}

export const QUESTIONS: readonly Question[] = [
  {
    id: "callMe",
    ask: "What should Cody call you?",
    why: "So messages sound like they are meant for you.",
    placeholder: "A nickname, or just your name",
  },
  {
    id: "weekday",
    ask: "What does a usual weekday look like?",
    why: "So Cody suggests chores when you are home and free.",
    placeholder: "School 8 to 3, soccer on Tuesdays, home by 5",
  },
  {
    id: "energy",
    ask: "When do you have the most energy?",
    why: "So the bigger jobs land when you can face them.",
    choices: ["Morning", "Afternoon", "Evening", "It changes"],
  },
  {
    id: "likes",
    ask: "Which chores don't you mind?",
    why: "So Cody offers these first.",
    placeholder: "Dishes, anything outside",
  },
  {
    id: "dreads",
    ask: "Which chores do you dread?",
    why: "So Cody breaks them into smaller steps or pairs you up.",
    placeholder: "Folding laundry",
  },
  {
    id: "gettingStarted",
    ask: "What helps you start something you've been putting off?",
    why: "So Cody's nudges actually help.",
    placeholder: "A timer, music, doing it with someone",
  },
  {
    id: "reminders",
    ask: "How should Cody remind you?",
    why: "So reminders don't feel like nagging.",
    choices: ["Short and direct", "Gentle", "Make it funny", "As few as possible"],
  },
  {
    id: "into",
    ask: "What are you into right now?",
    why: "So Cody suggests things you would enjoy.",
    placeholder: "Minecraft, baking, a TV show",
  },
  {
    id: "anythingElse",
    ask: "Anything else Cody should know?",
    why: "Anything that would help Cody help you.",
    placeholder: "I'm never free on Sunday mornings",
  },
];

export type Answers = Partial<Record<string, string>>;

/** The longest answer Cody keeps for one question. */
export const ANSWER_MAX = 1000;

/** The answers that have something in them, in question order. */
export function answered(answers: Answers): Array<{ question: Question; answer: string }> {
  return QUESTIONS.flatMap((question) => {
    const answer = answers[question.id]?.trim() ?? "";
    if (answer === "") return [];
    if (question.choices && !question.choices.includes(answer)) return [];
    return [{ question, answer }];
  });
}

/** The note the answers become. Questions left blank are left out. */
export function questionnaireNote(name: string, answers: Answers): { title: string; body: string } {
  const body = answered(answers)
    .map(({ question, answer }) => `**${question.ask}**\n${answer}`)
    .join("\n\n");
  return { title: `Getting to know ${name}`, body };
}
