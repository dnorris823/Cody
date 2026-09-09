# A small computer that keeps track of the family

The short version. 8 September 2026.

This is the non-technical half of the plan, written to be read by the family
rather than by an engineer. The decisions behind it are in [PLAN.md](PLAN.md).

I want to put a device about the size of a paperback in the office. It runs an
assistant that knows our schedule, our lists, and our notes, and it tells us
what we need to know before we have to ask.

## What it actually is

A small, quiet computer that stays on all the time. It uses about as much
electricity as a phone charger. It has no screen, no camera, and no microphone.
It sits on a shelf and you never touch it.

What you touch is a web page on your phone. You open it like any other app, type
a question, and get an answer. It is Claude, the same assistant I already use,
except this one remembers our family and can do things on its own.

## A message it would send on its own

> **Household assistant**
>
> Good morning. Tuesday the 15th.
>
> You have two things booked at 3:30. One of them needs to move.
>
> Trash goes out tonight.
>
> The car registration expires Friday. It takes about ten minutes online.
>
> Three things are still on the shopping list from the weekend.
>
> Nothing else needs you today.

Example of the daily message. Not real data.

## How you would use it

Two ways, and the second is the one that matters.

### You ask it things

> **When is the dentist?**
>
> Thursday the 24th at 3:40. It is on your calendar, not mine.

> **Add dog food and coffee to the list.**
>
> Added. The list has five things on it now.

> **What is happening this weekend?**
>
> Saturday is open until 4. Sunday you said you wanted to leave free, so I have
> kept it clear.

> **Remind me to call the insurance people when they open.**
>
> I will tell you at 8 tomorrow morning.

### It tells you things you did not ask

This is the part a phone app cannot do. Every morning it looks at the week and
sends one short message. It notices when two things are booked at the same time.
It notices a renewal date coming up. On Sunday evening it sends a summary of the
week ahead.

You do not have to remember to check anything. That is the whole idea.

## What I think it gets us

- **One place for the boring stuff.** Renewals, appointments, lists, who is
  picking up what. Right now that lives in two heads, three apps, and a text
  thread. This gives it one home that either of us can ask.
- **Fewer dropped balls.** The failures that cost us are the ones nobody was
  tracking. A registration that lapsed. A double booking found at 3:25.
  Something checking every morning catches those.
- **Less of it landing on one of us.** Keeping the household schedule in your
  head is real work, and it is invisible work. Handing the tracking to something
  else spreads it out.
- **It survives the move.** It fits in a backpack and needs no setup at the
  other end. Whatever we teach it here comes with us.

## What happens to our information

This is the reason I want a box in the house instead of just using an app, so it
is worth being precise about.

- **What it stores stays here.** Our schedule, lists, and notes live on that
  computer, in our house. No company keeps a readable copy. The backup is
  encrypted before it leaves, so the backup company stores something they cannot
  open.
- **What it sends out.** To answer a question, it sends that question to
  Anthropic, the company that makes Claude. That is how the intelligence works,
  and I do not want to pretend otherwise. It sends the question, not our whole
  file.
- **What it never records.** No passwords, no account numbers, no card numbers.
  I write that rule into the system and it refuses. Medical details and anything
  about the kids stay on our machine and never go into any outside service.
- **What it cannot do.** It has no microphone and no camera. It is not listening
  in the house. It only knows what we type into it.
- **Nothing is open to the internet.** Only our phones can reach it, through a
  private connection. There is no website anyone else can find.

## What it costs

To start:

| Item | Note | Cost |
|---|---|---|
| The computer | Small, new, comes with everything installed | $190-220 |
| A hard drive | Free if I can reuse the one in the old tower. I check first. | $0-180 |
| **One-time total** | | **$190-400** |

Every month:

| Item | Note | Cost |
|---|---|---|
| Electricity | About the same as leaving a phone charger plugged in | about $0.50 |
| Encrypted backup | Offsite copy, in case of fire or theft | about $2 |
| The AI itself | Charged by usage. I set a hard ceiling before it ever runs, so it cannot spend more than we agree. | we set the cap |

The honest version of the last line: I do not know the exact monthly number
until we use it for a month. That is why the cap goes on first. Pick a number
you are comfortable with and it physically cannot go past it. We look at the
real figure after a month and decide whether it earned its keep.

## Things you should know before saying yes

A version of this pitch with no downsides would not be worth trusting. Here are
the real ones.

- **It will get things wrong.** It is an assistant, not an oracle. It will
  misread something occasionally. Do not let it be the only place a doctor
  appointment lives, at least not for a while.
- **It is one more thing that can break.** If it goes down, nothing is lost. The
  calendar and the photos still exist. But there will be evenings where I am
  fixing it instead of doing something else.
- **The first few weeks will be rough.** It will be annoying before it is
  useful. That is normal, and it is the part where your complaints are the most
  valuable thing I have.
- **It costs money every month.** Small, capped, but not zero. And it is a new
  recurring line, which is worth saying out loud rather than burying.
- **Your questions go to Anthropic to get answered.** They are not stored by
  them as our family file, but they do leave the house in order to be answered.
  That is the trade for it being smart.
- **We can stop at any time.** Nothing depends on it. If it is annoying in a
  month, I unplug it and we are exactly where we are today, minus the cost of
  the box.

## What I need from you

- **One app install and one login.** Tailscale on your phone, so you can reach
  it from anywhere. It is the private connection. Five minutes, once.
- **Tell me what you actually want it to do.** If I build this from my own head
  I will build the wrong thing. The stuff that annoys you is the stuff worth
  automating.
- **Use it for two weeks and complain freely.** Specifically about what is slow,
  confusing, or wrong. That feedback is the only way it gets good.
- **Agree on the monthly ceiling.** Pick the number. I will set it before it
  runs once.
- **Read the one-page card when I write it.** What to do if it stops working,
  and where the backup lives. So you are never stuck waiting for me.

## How this goes

| When | Step | What happens |
|---|---|---|
| Before anything else | Get the old photos safe | Three copies, one of them off-site and encrypted, tested by actually restoring it. This happens whether or not we do the rest of it. |
| Then | Order the box | One purchase. It arrives in a week. |
| A weekend | Set it up | Mostly me at a keyboard. You install one app and log in once. |
| Two weeks | Rough and annoying | It works but says dumb things. You tell me what is wrong. |
| A month in | We look at the real numbers | What it cost, what it caught, whether it earned its shelf space. Then we decide to keep it or stop. |

The test is simple. In a month, has it caught something we would have missed?

If it has, it stays. If it has not, I unplug it and we have a small backup
server, which is worth having anyway.
