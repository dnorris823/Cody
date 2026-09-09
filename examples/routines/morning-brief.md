---
name: morning-brief
schedule: "0 6 * * *"
audience: [example-person]
enabled: true
---

Read today and tomorrow from `events/`, the last three days of `log/`, and the
profile in `people/` for each person in the audience.

Write one short brief. In this order:

1. Anything double booked, or booked too close together to make.
2. Anything with a deadline inside seven days.
3. Anything sitting unfinished on a list.

Say nothing about a day that needs nothing. A brief that lists everything is a
brief nobody reads.

Afterwards, append one line to today's file in `log/` recording what you
flagged, so tomorrow you do not repeat yourself.
