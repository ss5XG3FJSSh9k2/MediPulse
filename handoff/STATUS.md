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
(queue complete)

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
- **R1-2** (`2ed3833`, 2026-12-06): `specs/R1-2-checks-and-contacts.md`
  - `npx tsc --noEmit`: pass
  - `npm test`: pass (24/24)
  - `npx expo lint`: pass
  - `npx expo export --platform android`: pass
  - Phone tests for Saheel (needs `npx expo run:android` because `expo-contacts` adds native code):
    - Doctor name "Nnn8" shows the message and Save is disabled; "Dr. Rao" saves.
    - Phone "3151010" is rejected; "98765 43210" and "+91 9876543210" save.
    - Allergy "Vbmn" shows the warning but saves; tapping the Penicillin chip adds it.
    - Pick from contacts fills name and number.
- **R1-3** (`720e917`, 2026-12-06): `specs/R1-3-today-screen.md`
  - `npx tsc --noEmit`: pass
  - `npm test`: pass (25/25)
  - `npx expo lint`: pass
  - `npx expo export --platform android`: pass
  - Notification cause: `occurrencesBetween` did not check `med.createdAt`, so a medicine added in the evening with an earlier morning time generated a morning occurrence for that day; if its follow-up/trigger landed at or before `Date.now()` when `scheduleNotificationAsync` ran, Android AlarmManager could fire it immediately. Fixed by excluding occurrences before `med.createdAt` (unless logged) and guarding `rebuildOnce` to never schedule reminders earlier than 5 seconds from now.
  - Phone tests for Saheel:
    - Take a dose: the card slides away, the undo bar shows for 5 seconds, Undo brings it back.
    - "Done today" lists finished doses and is folded by default.
    - Add a medicine in the evening with a morning time: no "Missed" dose for this morning, no notification for it.
    - A medicine with 1 dose left and 3 doses a day shows "less than a day left".
- **R1-4** (`25719a2`, 2026-12-06): `specs/R1-4-emergency-access.md`
  - `npx tsc --noEmit`: pass
  - `npm test`: pass (26/26)
  - `npx expo lint`: pass
  - `npx expo export --platform android`: pass
  - Phone tests for Saheel:
    - The red button is on all five tabs and opens the emergency card.
    - Long press shows the call choices.
    - Lock the phone with "Show on lock screen" on: the notification has a Call action that reaches the dialer.
    - Two medicines with the same name show once on the card and the notification.
- **R2-1** (`1482adf`, 2026-12-06): `specs/R2-1-first-launch-and-contacts.md`
  - `npx tsc --noEmit`: pass
  - `npm test`: pass (27/27)
  - `npx expo lint`: pass
  - `npx expo export --platform android`: pass
  - Note: Sync against `http://192.168.1.17:8080` was not run (server not started here); `docs/openapi.yaml` and `docs/BACKEND-PROMPTS.md` Step 12 are updated for Tasneem, and `applyServerChanges` preserves local `emergencyContacts` when pulling from an older server.
  - Phone tests for Saheel:
    - Clear the app data (or reinstall) and go through the 4 steps; the emergency card shows everything entered.
    - Add 3 contacts, make the second one main; the lock-screen notification calls the new main contact.
    - Sync with the server: still works; after a pull the contacts are still there.
    - Existing data: the old single emergency contact shows up as the first contact after the update.
- **R3-1** (`8b5dc64`, 2026-12-06): `specs/R3-1-today-by-time.md`
  - `npx tsc --noEmit`: pass
  - `npm test`: pass (28/28)
  - `npx expo lint`: pass
  - `npx expo export --platform android`: pass
  - Phone tests for Saheel:
    - Add 4 medicines at 8:00 AM and 2 at 9:00 PM: Today shows 2 cards.
    - Take all at 9:00 PM logs both; Undo brings both back.
    - At a shared time, one notification lists all medicines; Taken from the notification marks all.
- **R3-2** (`6291267`, 2026-12-06): `specs/R3-2-many-medicines.md`
  - `npx tsc --noEmit`: pass
  - `npm test`: pass (29/29)
  - `npx expo lint`: pass
  - `npx expo export --platform android`: pass
  - Phone tests for Saheel:
    - Type "met" in the name: Metformin is suggested; tapping fills it.
    - With 10+ medicines, search finds one by part of its name.
    - Add another like this copies the schedule but leaves the name empty.
- **R3-3** (`5b25094`, 2026-12-06): `specs/R3-3-scan-pack-and-bill.md`
  - `npx tsc --noEmit`: pass
  - `npm test`: pass (30/30)
  - `npx expo lint`: pass
  - `npx expo export --platform android`: pass
  - Photo deletion guarantee: `takePictureAsync` writes only to the camera cache URI; `capture()` in `src/app/medicine/scan.tsx` deletes `photoUri` via `FileSystem.deleteAsync(photoUri, { idempotent: true })` inside `finally`, so it is deleted whether reading succeeds, fails, or returns low confidence; recognised text is held in memory only in `src/scan/packScan.ts` until consumed/cleared.
  - Phone tests for Saheel (needs `npx expo run:android` because `modules/image-ocr` adds native ML Kit code):
    - Scan a Dolo 650 (or any) strip: name and strength fill in, labelled "from photo".
    - Scan a pharmacy bill with 2 to 3 medicines: the review list shows them; adding fills each form.
    - A handwritten note shows the "Couldn't read this" message.
    - The photo is not in the Gallery afterwards.

## For Saheel after the queue

- Specs R1-2 (contact picker) and R3-3 (text reading) add native code, so the phone needs a new build: `npx expo run:android`, not only a Metro reload.
- Phone tests to do are listed under each Done entry.
