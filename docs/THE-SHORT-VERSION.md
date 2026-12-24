# An assistant that keeps track of the family

The short version. 5 December 2026.

This is the non-technical half of the plan, written to be read by the family
rather than by an engineer. The decisions behind it are in
[ARCHITECTURE.md](ARCHITECTURE.md).

I want us to have an assistant called Cody. It knows our calendar, our chores,
and our notes, and it tells us what we need to know before we have to ask.

The first version of this plan was a small box on a shelf in the office. That
changed. Cody runs on the computer in the office for now, and then on a small
server I rent for a month or two. We decide on a box of our own after the move.

## What it actually is

A program that stays on all the time on a computer neither of us touches. It
has no screen, no camera, and no microphone.

What you touch is a web page on your phone. You open it like any other app.
There is a page for chores, a page for the calendar, and a button on every page
to ask Cody something. It is Claude, the same assistant I already use, except
this one knows our household and can do things on its own.

Cody has its own Gmail address. We share our calendar with that address, and we
forward the mail we want it to see. It never signs in to your account or mine.

## What works today

Updated 24 December 2026. The rest of this page is the plan. This part is what
you can use now.

- **Tonight, cut to the time you have.** Tell Cody how many minutes you have for the
  house, and it shows the chores that fit and says why. The rest can wait. Below that
  are the next seven days, with the calendar.
- **Chores, by room.** Each area of the house has an owner, and its chores go
  to that person. A chore can also take turns, or go to whoever gets to it. A chore can repeat every day, every few days, every week, on
  one day each week such as trash on Tuesday, or once a month.
- **Tasks, done once.** Something like "Return the library books" has a day it
  is due by, and can stay out of sight until it's time. A task nobody has shows
  to both of us, and either one can take it. One thing can wait for another, so
  "Book the train" doesn't show before "Pick the dates" is done.
- **Tags.** A label on a chore, such as "Outside". A tag can add points or put
  its chores first. One tag marks the few things that are enough on a hard
  evening.
- **Plans.** A trip, a birthday or a visit, with everything to do before it.
  Each job shows up when it's time. Cody can write the list from one sentence,
  and nothing is saved until one of us has looked it over. A plan can also start
  from a template, and a good plan can become one for next time. When a trip or
  a birthday on the calendar gets close, Cody offers to make the plan. The day
  after it's over, Cody asks once what to do with the jobs that are left.
- **No keeping score.** Cody never adds up who does more. A chore that keeps not
  happening gets one question on Sunday: keep it, do it less often, or drop it.
- **Ask for a hand.** Ask the other person to take one chore this time. They
  say yes or no, and it comes back to you after.
- **The calendar.** Every calendar shared with Cody, on one page. Cody only
  reads it.
- **Ask Cody.** The round button on every page. It answers from our chores,
  notes and calendar, and it can add or move chores. Every change it makes
  shows on the History page, and any change can be undone.
- **Notifications.** One reminder in the evening with your chores for tonight,
  and a note when someone gives you a chore.
- **Points and perks.** Doing chores earns points to spend on small treats we
  agree on. They stay hidden unless you turn them on in Settings.
- **Briefs.** A short message each morning about your day, and one on Sunday
  about the week. Each of us can set them to come only when asked, or turn them
  off.

Not built yet: reading the mail we forward.

## A message it would send on its own

> **Cody**
>
> Good morning. Tuesday the 15th.
>
> You have two things booked at 3:30. One of them needs to move.
>
> Trash goes out tonight. It's yours this week.
>
> The car registration expires Friday. It takes about ten minutes online.
>
> Nothing else needs you today.

Example of the daily message. Not real data. Cody can't read renewal dates from
our mail yet.

## How you would use it

Two ways, and the second is the one that matters.

### You ask it things

> **When is the dentist?**
>
> Thursday the 24th at 3:40. It's on the shared calendar.

> **Give the bathroom chores to me.**
>
> Done. They're yours now. You can undo it from the History page.

> **What is happening this weekend?**
>
> Saturday is open until 4. Sunday is free after lunch.

> **Add a weekly chore to clean the fridge.**
>
> Added. It goes to whoever owns the kitchen.

### It tells you things you did not ask

This is the part a phone app cannot do. Every morning it looks at the day and
sends one short message. It notices when two things are booked at the same time.
It notices a renewal date in the mail we forward. On Sunday evening it sends a
summary of the week ahead. In the evening it tells you what's left on your
chore list, and nothing at all when there isn't anything.

You do not have to remember to check anything. That is the whole idea.

## What I think it gets us

- **One place for the boring stuff.** Renewals, appointments, chores, who is
  picking up what. Right now that lives in two heads, three apps, and a text
  thread. This gives it one home that either of us can ask.
- **Fewer dropped balls.** The failures that cost us are the ones nobody was
  tracking. A registration that lapsed. A double booking found at 3:25.
  Something checking every morning catches those.
- **Less of it landing on one of us.** Keeping the household schedule in your
  head is real work, and it is invisible work. Handing the tracking to something
  else spreads it out.
- **Nothing to pack for the move.** While it lives on the rented server, it
  keeps running through the move. Your phone reaches it at the same address
  before and after.

## What happens to our information

This is worth being precise about, and some of it changed since the first
version of this plan.

- **Where it lives.** Our chores, notes, and settings sit in one file. For now
  that file is on the office computer. Next it moves to a server rented from a
  hosting company. That company runs the machine, so it could in principle read
  the disk. That is the trade for Cody staying up through power cuts and the
  move. Later we can bring it home to a box of our own.
- **What Google holds.** Cody's Gmail keeps the mail we forward to it. Its
  account can see the calendar we share. Google already holds our own mail and
  calendar, so this is one more Google account, not a new company.
- **What it sends to Anthropic.** To answer a question, Cody sends the question
  to Anthropic, the company that makes Claude. It also sends what it looks up to
  answer it, such as the chores or the week's events. To pull dates out of
  forwarded mail, it sends that mail too. Under Anthropic's terms for paying
  customers, they do not train their models on it. That is how the intelligence
  works, and I do not want to pretend otherwise.
- **What a web search sends.** Ask Cody to look something up and it sends a few
  search words out, through Anthropic's search. It is told to leave out our
  names, our address, and anything from the notes or the calendar. If you ask
  about a health question, the topic goes in the search, but not whose it is.
  It can search, but it cannot open web pages itself.
- **Medical mail, said honestly.** The first version of this promised that
  medical details would never go to an outside service. That is not true if we
  forward mail from the doctor's office. That mail sits in Cody's Gmail and goes to
  Anthropic so Cody can find the appointment dates. If that is not okay, we
  simply don't forward that mail. Notes can also be marked sensitive, and Cody
  reads those only when one of us asks about that subject directly.
- **What it never records.** No passwords, no account numbers, no card numbers.
  That rule is built into the code, and it refuses.
- **The backup.** Every night it makes a copy, scrambles it with a password only
  we have, and sends it to a backup company. They store something they cannot
  open.
- **What it cannot do.** It has no microphone and no camera. It is not listening
  in the house. It only knows what we type, share, or forward to it.
- **Nothing is open to the internet.** Only our phones can reach it, through a
  private connection called Tailscale. There is no website anyone else can find.
- **You can see everything it does.** The History page lists every change, by
  whom, and marks the ones Cody made. Any of them can be undone.

### How to stop it seeing something

- **A calendar:** stop sharing it with Cody's address. It loses access at once.
- **One event:** mark it "Private" in Google Calendar. Cody sees only "Busy".
- **Some mail:** delete the forwarding filter in Gmail.
- **A note:** mark it sensitive, or delete it.

## What it costs

Nothing to buy up front. The office computer is already on.

Every month:

| Item | Note | Cost |
|---|---|---|
| The rented server | From the move onward. A small one is enough. | a few dollars |
| Encrypted backup | Free up to 10 GB, and our file is a few megabytes. | $0 |
| The AI itself | Charged by usage. A hard ceiling is already set. | up to $60, likely far less |

The honest version of the last line: I do not know the exact monthly number
until we use it for a month. My estimate is about $30 a month for everything.
The ceiling is $60, and I have only put $20 of credit in so far, so it cannot
spend more than that without me adding more. A typical question costs about a
cent. We look at the real figure after a month and decide whether it earned its
keep.

## Things you should know before saying yes

A version of this pitch with no downsides would not be worth trusting. Here are
the real ones.

- **It will get things wrong.** It is an assistant, not an oracle. It will
  misread something occasionally. Do not let it be the only place a doctor
  appointment lives, at least not for a while.
- **It is one more thing that can break.** If it goes down, nothing is lost. The
  calendar still lives at Google. But there will be evenings where I am fixing
  it instead of doing something else.
- **The first few weeks will be rough.** It will be annoying before it is
  useful. That is normal, and it is the part where your complaints are the most
  valuable thing I have.
- **It costs money every month.** Small, capped, but not zero. And it is a new
  recurring line, which is worth saying out loud rather than burying.
- **Companies are involved.** A hosting company holds the live copy, Google
  holds Cody's mail, and Anthropic sees what Cody needs to answer each question.
  None of them can see the backup.
- **We can stop at any time.** Nothing depends on it. If it is annoying in a
  month, I switch it off and cancel the server, and we are exactly where we are
  today.

## What I need from you

- **One app install and one login.** Tailscale on your phone, so you can reach
  Cody from anywhere. I send you an invite, you accept it and sign in with your
  Google account. Five minutes, once.
- **Decide what mail Cody should see.** If you want it to catch your school or
  renewal mail, I can help you set up the forwarding filters. If not, it works
  fine without them.
- **Tell me what you actually want it to do.** If I build this from my own head
  I will build the wrong thing. The stuff that annoys you is the stuff worth
  automating.
- **Use it for two weeks and complain freely.** Specifically about what is slow,
  confusing, or wrong. That feedback is the only way it gets good.
- **Say if $60 a month is too high a ceiling.** I can lower it in a minute.

## How this goes

| When | Step | What happens |
|---|---|---|
| Now | Running on the office computer | My phone reaches it. It reads the shared calendar and backs up every night. |
| Next | Your phone joins | You install Tailscale and accept the invite. I add you to Cody. |
| Two weeks | Rough and annoying | It works but says dumb things. You tell me what is wrong. |
| A month in | We look at the real numbers | What it cost, what it caught, whether it earned its keep. Then we decide to keep it or stop. |
| Around the move | It moves to the rented server | Same address on our phones. Nothing for you to set up again. |
| After the move | We decide on a box of our own | A box at home costs less than the server after about three years. |

The test is simple. In a month, has it caught something we would have missed?

If it has, it stays. If it has not, I switch it off and cancel the server.
