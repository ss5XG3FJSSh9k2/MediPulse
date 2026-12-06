# R3-3: Scan a medicine strip, box or pharmacy bill

Saheel's idea: photograph the medicine, fill the fields from the photo, and remove the photo once the data is taken. Everything stays on the phone.

Do R3-2 first (it adds the name list and "Add another", used here).

## What it reads
- **Strip or box** (one medicine): name, strength, form, and the "contains" line.
- **Pharmacy bill or printed e-prescription** (several medicines): each medicine line with name, strength and quantity.
- **Not handwritten prescriptions.** If almost no text is found, say: "Couldn't read this. Handwritten prescriptions can't be read; type the medicine in instead."

## Text reading module
- Make a local Expo module `modules/image-ocr/` the same way Studyish's `C:\dev\studyish\modules\page-ocr` is made (look at it: `android/build.gradle` uses `com.google.mlkit:text-recognition:16.0.1`, the bundled Latin model, no Play Services download).
- Android only; iOS stub that throws "Not supported".
- One function: `AsyncFunction("readImage") { path: String -> Map }`: decode the JPEG (strip `file://`, respect EXIF rotation, scale so the long side is at most 2000 px), run ML Kit, return `{ text, width, height, ms, lines: [{ text, top, left, width, height }] }` with lines in reading order. Recycle the bitmap in `finally`. Errors as `CodedException` (`ERR_IMAGE_OPEN`, `ERR_OCR`).
- `src/scan/readImage.ts`: typed wrapper.
- ProGuard: keep the module's package, like FIX-13 does in Studyish.
- No network call anywhere in this feature.

## Parsing (pure functions in `src/domain/packText.ts`, tested in `src/domain/domain.test.ts`)
- `parsePack(lines)` returns `{ name, strength, form, contains, confidence }`:
  - strength: the first match of a number followed by mg, mcg, g, ml, IU or % (e.g. "650 mg", "0.5 mg", "5 ml");
  - form: tablet, tablets, capsule, syrup, suspension, drops, injection, inhaler, cream, ointment, gel, mapped to the app's forms;
  - contains: a line starting with or containing "each", "contains" or "composition";
  - name: the line with the tallest text height that isn't a strength, form, company or price line, with a trailing strength removed from it ("DOLO 650" gives name "Dolo 650" and strength only if "mg" is present elsewhere). Title-case it.
  - Then check the name against the user's past medicine names and the R3-2 list; if one matches closely (same start, or at most 2 letters different), offer it as the suggestion.
- `parseBill(lines)` returns a list of `{ name, strength, quantity }`: lines with a medicine-like name followed by a quantity column and a price. Skip totals, GST, taxes, addresses, dates, phone numbers.
- Tests with sample text for: a Dolo 650 strip, a syrup box with "5 ml", a bill with 3 medicines and a GST line, and nonsense text (returns low confidence).

## Screens
- Add medicine: a "Scan the strip or box" button at the top. It opens a full-screen camera (reuse the `expo-camera` setup of `src/app/vitals/scan.tsx`), takes one photo, reads it, and fills the empty fields only (never overwrite what the user typed). Each filled field gets a small "from photo" label until edited. The "contains" line goes into Notes.
- Medicines tab: "Scan a pharmacy bill". After reading, a review list: each found medicine with a checkbox (all ticked), editable name, strength and quantity. "Add selected" opens Add medicine for each one in turn, with name, strength and stock (from quantity) filled, so the user only sets the schedule. Use R3-2's "Add another" flow to step through them.
- A visible line on both: "The photo is deleted after reading. Always check the details against the pack."
- Nothing is ever saved without the user pressing Save.

## The photo is deleted
- Take the photo into the cache folder only (`takePictureAsync` result in cache). Never save it to the Gallery, never copy it into records, never sync it.
- Delete it with `expo-file-system` right after `readImage` returns, in a `finally`, whether reading worked or not, and also if the user cancels. The recognised text is kept in memory only until the form is saved or closed; don't write it to the database or logs.
- Test: after a scan, the cache folder has no leftover image (check in code with a directory listing in a dev-only check, or explain how it is guaranteed in STATUS.md).

## Don't
- Don't change `server/` or sync.
- Don't add brand-name datasets or any download.
- No italic text.

## Check on the phone (list under Done; needs a new build, `npx expo run:android`)
- Scan a Dolo 650 (or any) strip: name and strength fill in, labelled "from photo".
- Scan a pharmacy bill with 2 to 3 medicines: the review list shows them; adding fills each form.
- A handwritten note shows the "Couldn't read this" message.
- The photo is not in the Gallery afterwards.

## Commit
`Add medicine: read strips, boxes and pharmacy bills on the phone, photo deleted after reading`
