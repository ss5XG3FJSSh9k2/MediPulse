# Medic app: build queue

Antigravity reads this first and works through the queue in order. Claude writes the specs and reviews. Saheel tests on the phone and pushes.

## How to work through the queue

1. Take the first spec under **Queue** that is not marked done. Read it fully, then read `AGENTS.md` and `README.md` if you have not this session.
2. Build it. App code only: never change anything in `server/`.
3. Run the checks: `npx tsc --noEmit`, `npm test`, `npx expo lint`, `npx expo export --platform android`. All must pass.
4. Commit with exactly the commit message written at the end of the spec. Commit only the files for that spec. The author is the repo's configured git user (Saheel). Do not add any `Co-authored-by`, `Generated-by` or similar trailer lines, and do not mention Claude or Antigravity in the message.
5. Do not push. Saheel pushes from GitHub Desktop.
6. Update this file: move the spec to **Done** with the date, the commit hash, the check results (one line each), and anything Saheel must test on the phone. Then continue with the next spec.
7. If a check fails and you cannot fix it within the spec's rules, or the spec is unclear: do not commit. Write the problem under **Blocked**, with the error text, and stop the queue.

## Queue

0. Done: Saheel committed the `specs/` folder and this file himself (`Plan: app specs for rounds 1 to 3`). Start with 1.
2. `specs/R1-2-checks-and-contacts.md`: field checks, contact picker, allergy and condition suggestions
3. `specs/R1-3-today-screen.md`: taken doses fold away, undo bar, first-day doses, "less than a day"
4. `specs/R1-4-emergency-access.md`: emergency button everywhere, clearer call buttons, call action on the lock screen
5. `specs/R2-1-first-launch-and-contacts.md`: first-launch setup, several emergency contacts
6. `specs/R3-1-today-by-time.md`: group doses by time, Take all
7. `specs/R3-2-many-medicines.md`: search, sort, name suggestions, add another like this
8. `specs/R3-3-scan-pack-and-bill.md`: read medicine strips, boxes and pharmacy bills, then delete the photo

## Blocked

(none)

## Done

- **R1-1** (`8607308`, 2026-12-06): `specs/R1-1-forms-and-input.md`
  - `npx tsc --noEmit`: pass
  - `npm test`: pass (23/23)
  - `npx expo lint`: pass
  - `npx expo export --platform android`: pass
  - Phone tests for Saheel (needs `npx expo run:android` because `react-native-keyboard-controller` / `react-native-reanimated` add native code):
    - Medicine edit: tap Notes at the bottom; it and Save medicine stay above the keyboard.
    - Health card: the doctor and emergency fields are reachable while typing.
    - Account and sync: eye button shows and hides the password.
    - Dose amount: tap the number, type 7, press Done; it shows 7.

## For Saheel after the queue

- Specs R1-2 (contact picker) and R3-3 (text reading) add native code, so the phone needs a new build: `npx expo run:android`, not only a Metro reload.
- Phone tests to do are listed under each Done entry.
