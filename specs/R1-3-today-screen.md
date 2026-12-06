# R1-3: Today screen

From Saheel's phone test.

## Problems
1. After Take or Skip, the dose card stays in the list with "Taken at 9:00 PM · Undo". With many medicines the list fills up with finished doses.
2. Undo opens an "Undo this?" alert: slow, and the alert is the only way back.
3. A medicine added at 8:46 PM with an 8:00 AM time showed today's 8:00 AM dose as "Missed", and a "Reminder: Freedays · 8:00 AM" notification fired at 8:46 PM.
4. Medicines tab: when stock lasts under a day it says "1 application left · about 0 days".

## Do

### Finished doses fold away (`src/app/(tabs)/index.tsx`)
- The Schedule list shows only doses still to do: upcoming, due and missed (missed ones keep their Take button).
- Taken and skipped doses of today go into a "Done today (N)" section at the bottom, folded by default. Tap the header to open or close it. Inside, each row is compact: time, name, "Taken at 9:00 PM" or "Skipped at 9:00 PM", and an Undo text button.
- When the last dose of the day is done, the schedule shows a small "All done for today" line above the folded section.
- Keep the "as needed" medicines section as it is.

### Undo bar
- After Take, Skip or Take all: the card slides out (short `LayoutAnimation` or Reanimated layout animation, under 250 ms), and an undo bar appears at the bottom above the tab bar for 5 seconds: "Freedays taken · Undo" (or "skipped"). Tap Undo: calls `undoDose` straight away, no alert. A second action replaces the bar.
- Undo from the "Done today" section also works straight away, without the alert.
- Put the bar in `src/ui/components.tsx` as a reusable `UndoBar` (or `Snackbar`) so later specs can use it.

### Doses from before the medicine existed
- In `src/domain/schedule.ts`: an occurrence is not counted (not due, not missed, not in reminders, not in adherence) when its time is before the medicine's `createdAt`, unless a dose log exists for it (people who log past doses keep them). Use this in the Today screen, `src/domain/reminderPlan.ts` and `src/domain/adherence.ts` through the same function, not three copies.
- Tests in `src/domain/domain.test.ts`: a daily 08:00 medicine created at 20:46 has no due or missed 08:00 dose that day, has one tomorrow, and adherence for that day counts 0 of 0 for it; with a log for 08:00 that day, it counts.
- Find why a notification fired at 8:46 PM for an 8:00 AM dose. Check `rebuildReminders` in `src/notify/reminders.ts` and the plan. Whatever the cause, guard it: never schedule a dose or follow-up notification whose trigger time is earlier than 5 seconds from now. Write the cause in STATUS.md.

### Stock text
- `src/app/(tabs)/medicines.tsx` and anywhere else the days-left text appears: under 1 day shows "less than a day left", 1 shows "about 1 day", more shows "about N days". Put the wording in a small domain function with a test.

## Don't
- Don't change `server/`, the database schema or sync.
- No italic text.

## Check on the phone (list under Done)
- Take a dose: the card slides away, the undo bar shows for 5 seconds, Undo brings it back.
- "Done today" lists finished doses and is folded by default.
- Add a medicine in the evening with a morning time: no "Missed" dose for this morning, no notification for it.
- A medicine with 1 dose left and 3 doses a day shows "less than a day left".

## Commit
`Today: finished doses fold away with an undo bar, no doses before a medicine was added`
