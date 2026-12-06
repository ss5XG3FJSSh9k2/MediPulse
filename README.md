# Medic

A medicine reminder and family health-card app (it grew out of the CareHub idea) for Android (and iOS) that works fully offline: reminders that ring on time, one tap to mark a dose, refill alerts, a record of every dose, and a PDF report for the doctor. One phone can look after the whole family.

Built with React Native + Expo. The optional sync server (Spring Boot + MySQL) is specified in [`docs/BACKEND-SPEC.md`](docs/BACKEND-SPEC.md).

## Features

- **Medicines:** name, strength, type (tablet, syrup, inhaler...), dose and unit, before or after food, colour, notes.
- **Schedules:** every day, chosen weekdays, every N days, or only when needed. Up to 8 times a day, a start date, and an optional fixed number of days.
- **Reminders:** local notifications with **Taken / Snooze / Skip** buttons, a follow-up if a dose isn't marked, and exact-time alarms on Android 12+.
- **Today:** a timeline of today's doses (upcoming, due, taken, skipped, missed) with one-tap actions and undo.
- **Stock:** each dose taken is subtracted, there's a refill alert at a level you set, and "about N days left".
- **Family:** several people on one phone, each with their own medicines, reminders and history.
- **History:** adherence % for 7, 30 or 90 days, a streak, a per-day chart, and a per-medicine breakdown.
- **Health card (CareHub):** each person can have a birth date, blood group, allergies, conditions, doctor, emergency contact and notes.
- **Emergency card:** one tap from Today (red cross) shows blood group, allergies, conditions, current medicines and call buttons. It can be **pinned to the lock screen** as an ongoing notification and shared as text.
- **Allergy check:** when you add a medicine that might match a listed allergy (for example Augmentin and penicillin, or Brufen and NSAIDs), Medic warns you before saving. It's a safety net, not a complete check.
- **Prescription shorthand:** tap `1-0-1`, `1-1-1`, `½-0-½` (or type it the way the doctor wrote it) and Medic sets the times from your own day (morning, afternoon, evening and night times are set in Settings).
- **Vitals log:** blood pressure, blood sugar (fasting, after a meal or random), weight, pulse, SpO2 and temperature. Each reading is flagged when it's outside the usual range, and each measure has its own trend chart and averages.
- **Appointments:** doctor visits and lab tests, with a reminder at 7 PM the day before and another 2 hours before. They show on Today and in the report.
- **Records:** photos or PDFs of lab reports, prescriptions, scans and bills for each person, with a viewer and sharing. A photo of the BP or sugar machine can be attached to a reading (as proof), and the doctor PDF lists the reports.
- **Coming: scan the machine.** The plan for reading BP and sugar screens from a photo with an on-device seven-segment model is in [`docs/MODEL-PLAN.md`](docs/MODEL-PLAN.md), and the data collection form is in [`docs/DATA-COLLECTION.md`](docs/DATA-COLLECTION.md).
- **Backup and restore:** everything in one .json file to save to Drive or another phone. Restoring merges with what's already there and never wipes it.
- **Doctor report:** a PDF of every medicine, dose counts and a day-by-day record, shared from the phone.
- **Privacy:** no account needed, and nothing leaves the phone unless you turn on sync.
- **Sync (optional):** sign in to a Medic server to back up and share between phones (last write wins).

## Run it

Requirements: Node 20+, Android Studio (SDK + an emulator, or a phone with USB debugging), JDK 17.

```bash
npm install
npx expo run:android      # builds a development build and installs it
```

Notifications and the native date picker need a **development build**. Expo Go isn't enough.

Release APK (no laptop needed after installing):

```bash
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease   # on Windows: gradlew assembleRelease
# APK: android/app/build/outputs/apk/release/app-release.apk
```

## Check it

```bash
npm run typecheck   # TypeScript
npm test            # unit tests for scheduling, adherence, reminder planning and validation
npx expo export --platform android   # bundles the app, catches broken imports
```

## How it works

```
src/
  app/                 screens (Expo Router)
    (tabs)/            Today, Medicines, Health, History, Settings
    medicine/edit.tsx  add / edit form
    medicine/[id].tsx  medicine detail, stock, pause, delete
    profiles.tsx       family members
    health/[id].tsx    health card editor
    emergency/[id].tsx emergency card, call buttons, lock-screen pin
    sync.tsx           account and sync
    vitals/            log a reading, history and chart per measure, scan the machine (camera)
    appointment/, appointments.tsx   doctor visits
    backup.tsx         backup to a file, restore
    records/           photo / PDF records: list, add, view
    welcome.tsx        first run
  domain/              pure TypeScript, unit-tested
    schedule.ts        medicines -> dose times, dose state (upcoming/due/taken/skipped/missed)
    adherence.ts       percentages, streak, per-day stats
    reminderPlan.ts    which notifications should exist right now
    validate.ts        form checks
    health.ts          age, allergy cross-check
    routine.ts         1-0-1 prescription shorthand
    vitals.ts          readings, ranges, stats
    appointments.ts    appointment reminders
    backup.ts          backup file format and checks
    records.ts         record kinds, file helpers
    sevenseg.ts        reads BP / sugar numbers from detected digit boxes (for Scan the machine)
  db/                  SQLite (expo-sqlite): schema, migrations, all reads/writes
  notify/reminders.ts  schedules notifications from the plan, handles Taken/Snooze/Skip
  scan/reader.ts       scan the machine: photo -> digit model (when added) -> form values
  report/report.ts     HTML -> PDF report (expo-print) and sharing
  sync/                client for the Medic server
  ui/                  theme and shared components
docs/
  BACKEND-SPEC.md      the server spec (for the Spring Boot backend)
  openapi.yaml         the API contract the app uses
  DATA-COLLECTION.md   Google Form plan for photos of home BP and sugar machines
  MODEL-PLAN.md        the "scan the machine" model: pipeline, datasets, targets
ml/                    Python, not part of the app bundle
  synth_sevenseg.py    synthetic BP / glucometer screens with YOLO labels
  sevenseg_post.py     Python copy of src/domain/sevenseg.ts
  check_post.py        checks the post-processing on true boxes
  make_notebook.py     builds train_sevenseg.ipynb (edit cells here)
  train_sevenseg.ipynb Colab: data, training, accuracy, TFLite export
```

**Reminders are rebuilt, not patched.** Whenever data changes or the app opens, `planReminders()` works out exactly which notifications should exist for the next 72 hours (at most 60, because of the iOS limit). `rebuildReminders()` then cancels the old ones and schedules those. Nothing goes out of sync after edits, deletes or undo. Open the app at least every few days so the window keeps moving.

**Dose identity:** a scheduled dose is `medicineId + "YYYY-MM-DDTHH:MM"` (local time), so a dose can be marked from the notification, the Today screen or another phone, and it's always the same dose.

**Missed** isn't stored. It's worked out: no log and more than N minutes past (60 by default, changeable in Settings).

## Known limits

- The notification buttons open the app briefly so the choice is always saved, even after Android has stopped the app in the background.
- Some phone makers' battery savers (Xiaomi, Oppo, Vivo, Samsung "deep sleep") can delay reminders. Set Medic to "Unrestricted" battery use.
- Records (photos and PDFs) stay on the phone: they aren't in the backup file or the sync yet. Share them from the record screen.
- Sync uses last write wins, so if two phones edit the same medicine at the same moment, one edit wins.

Medic is a reminder tool, not medical advice.
