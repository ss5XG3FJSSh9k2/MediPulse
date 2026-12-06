# R3-1: Today grouped by time, Take all

Saheel's question: what does Today look like with 50 medicines? Today it is one card per dose, so 50 medicines at 3 times a day is 150 cards.

## Do (`src/app/(tabs)/index.tsx`, logic in `src/domain/`)
- Group the still-to-do doses (R1-3 already moved finished ones to "Done today") by their scheduled time for the selected person. One card per time: "8:00 AM · 6 medicines", with the state of the slot (Upcoming, Due now, Missed) and two buttons: **Take all** and **Open**.
- A slot with one medicine shows that medicine directly, as today (no extra tap).
- Open: expands the card to list each medicine of that time, each with its own Take / Snooze / Skip. Only one slot is open at a time. The next due slot (the first not finished) opens by default; the rest stay folded.
- Take all: logs every medicine in that slot as taken, in one database write if `repo.ts` allows (add a `logDoses` batch function if needed, with `emitDataChanged()` once), then the R1-3 undo bar: "6 medicines taken · Undo" undoes all six.
- Stock: Take all subtracts stock for each medicine as single Take does; low-stock alerts still fire per medicine.
- Snooze for the whole slot: a "Snooze all" in the opened card's top row.
- Notifications: when several medicines of the same person are due at the same time, show one notification "8:00 AM: 6 medicines" (names in the body, cut to fit), with actions Taken (all), Snooze, Open. Keep one notification per dose when it's a single medicine. Change this in `src/domain/reminderPlan.ts` (plan) and `src/notify/reminders.ts` (content and actions), and make the "Taken" action log all of them.
- "All people" view is not needed; this is per selected person, as today.
- Domain tests: grouping by time, slot state, Take all logging every dose once, plan producing one grouped reminder for 3 same-time doses and separate ones for different times.

## Don't
- Don't change `server/` or the sync format (each dose is still its own dose log).
- No italic text.

## Check on the phone (list under Done)
- Add 4 medicines at 8:00 AM and 2 at 9:00 PM: Today shows 2 cards.
- Take all at 9:00 PM logs both; Undo brings both back.
- At a shared time, one notification lists all medicines; Taken from the notification marks all.

## Commit
`Today: group doses by time with Take all, one reminder per time slot`
