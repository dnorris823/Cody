# Cody plan

Status: placeholder. This file does not yet hold the plan.

The plan currently lives in a Claude artifact:
https://claude.ai/code/artifact/edbdc018-9f15-405f-8a32-0617c8db1eee

That artifact loads its content over an authenticated API call, so tooling
cannot read it from the URL alone. Paste the plan text into this file to make
the repo self-contained.

Once the content lands here, treat this file as the source of truth and keep the
artifact in step with it, or retire the artifact.

## What we know so far

- Cody is an AI agent that acts as chief of staff for the Norris family.
- Cody runs on an always-on Linux machine in the home.

## Open questions

- What does Cody do first? Name the smallest useful version.
- Which language and runtime?
- Which model or models, and does any inference run locally?
- Which services does Cody connect to, such as calendar, mail, and messaging?
- How do family members talk to Cody?
- Which machine, and how does Cody start on boot?
- Where does state live, and how is it backed up?
- What is Cody allowed to do without asking a human?
