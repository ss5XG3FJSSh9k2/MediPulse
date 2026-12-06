# R1-2: Field checks, contact picker, suggestions

From Saheel's phone test: the app accepted "Nnn8" as a doctor's name, "3151010" as a phone number, and "Heh" / "Vbmn" as an allergy and a condition. Nothing on the health card is checked today (`src/domain/validate.ts` only checks medicines).

## Rules (pure functions in `src/domain/validate.ts`, with tests in `src/domain/domain.test.ts`)

### Hard checks: show the message under the field and keep Save disabled until fixed
- **Person names** (profile name, doctor name, emergency contact name): trimmed, 2 to 60 characters, letters in any script (use Unicode `\p{L}` and `\p{M}` with the `u` flag, so Hindi, Telugu and Urdu names work), spaces, and `.` `'` `-` only. No digits. Message: "Use letters only, like Dr. Rao." A leading "Dr." or "Dr" is fine.
- **Phone numbers** (doctor phone, emergency contact phone): remove spaces, dashes, brackets. Then valid if one of:
  - Indian mobile: optional `+91` or `0`, then 10 digits starting with 6, 7, 8 or 9;
  - Indian landline: `0` plus 10 digits (area code and number), or `+91` plus 10 digits;
  - international: `+` then 8 to 15 digits.
  Message: "Enter a 10-digit mobile number, or include the country code."
  Store the number as typed but trimmed (don't reformat it).
- **Date of birth**: not in the future, age at most 120. Message: "Check the date of birth."
- **Medicine name**: 2 to 60 characters with at least one letter (digits allowed: "Dolo 650", "B12"). Message: "Enter the medicine name."
- Empty optional fields are always fine. Only check what was typed.

### Soft check: a warning, Save still works
- **Allergies and conditions** (each comma-separated item): warn if an item has fewer than 3 letters, or has no vowel (a e i o u y, any case) and is longer than 3 letters, or is the same letter repeated. Show under the field: "Check: 'Vbmn' doesn't look like a word." Only for Latin-script text; skip the check for other scripts.

## Suggestions for allergies and conditions
- Under each of the two fields, a row of chips the user can tap to add (tap again to remove). If the field already has the item (case-insensitive), the chip shows as selected.
  - Allergies: Penicillin, Sulfa drugs, Aspirin, Ibuprofen, Peanuts, Shellfish, Eggs, Milk, Dust, Pollen, Latex.
  - Conditions: Diabetes, High blood pressure, Asthma, Thyroid, Heart disease, Kidney disease, Epilepsy, Pregnancy.
- Keep the lists in one place in `src/domain/` (for example `health.ts`), so later specs can reuse them.
- Typing stays free: anything can be typed after a comma.

## Contact picker
- Next to the emergency contact fields and the doctor fields on the health card: a "Pick from contacts" button that fills both the name and the phone.
- Use `expo-contacts` (`npx expo install expo-contacts`). Read the SDK 58 docs and use the system contact picker if the library offers one that needs no READ_CONTACTS permission on Android; if a permission is needed, ask only when the button is tapped, explain why in one line, and do nothing if refused. Never read or store the whole contact list.
- If the picked contact has several numbers, let the user choose one.
- Add the config plugin to `app.json` with a short permission sentence: "Medic opens your contacts only when you pick an emergency contact or a doctor."

## Apply the checks
- Health card screen: names, phones, date of birth (hard), allergies and conditions (soft).
- Profiles (Family members): the person's name (hard).
- Welcome screen: the name (hard).
- Medicine edit: medicine name (hard), keep the existing checks.
- Appointment edit: the doctor field uses the person-name rule; the "Visit for" title only needs 2 or more characters.
- Existing bad data stays as it is until the user edits that screen; then the checks apply. Don't change data on startup, don't block sync.

## Don't
- Don't change `server/` or the sync format.
- No italic text.

## Check on the phone (list under Done)
- Doctor name "Nnn8" shows the message and Save is disabled; "Dr. Rao" saves.
- Phone "3151010" is rejected; "98765 43210" and "+91 9876543210" save.
- Allergy "Vbmn" shows the warning but saves; tapping the Penicillin chip adds it.
- Pick from contacts fills name and number. This needs a new build (`npx expo run:android`).

## Commit
`Health card: check names and phone numbers, pick from contacts, suggest allergies and conditions`
