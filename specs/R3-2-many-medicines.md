# R3-2: Many medicines: search, sort, faster adding

Saheel: with many medicines, scrolling the list and adding each one by hand is a headache.

## Medicines tab (`src/app/(tabs)/medicines.tsx`)
- Use a `FlatList` (or `SectionList`), not a ScrollView with `map`, so long lists stay smooth.
- Search box at the top (shows when there are more than 5 medicines): filters by name, strength and notes as you type, case-insensitive.
- Sort chips: Name (A to Z), Time (first dose of the day), Running low first. Remember the choice in settings.
- Compact rows: name, strength, schedule in one line, a small "Refill" or "Paused" pill. Tap opens the medicine.
- Paused and ended medicines go into a folded "Paused and finished (N)" section at the bottom.

## Name suggestions while typing (medicine edit)
- As the user types the medicine name (2+ letters), show up to 6 suggestions under the field; tap fills the name.
- Sources, in order: the user's own past medicine names (all people, including deleted, most recent first), then a bundled list of common generic medicine names.
- The bundled list: a plain array in `src/domain/medicineNames.ts` of common generic (not brand) names used in India, about 150 to 300, for example Paracetamol, Metformin, Amlodipine, Telmisartan, Atorvastatin, Pantoprazole, Levothyroxine, Cetirizine, Amoxicillin, Azithromycin, Losartan, Glimepiride, Aspirin, Clopidogrel, Montelukast, Vitamin D3, Vitamin B12, Iron, Calcium. Generic names only; no brand names and no copied dataset. Simple prefix and word-start matching, no fuzzy library.

## Add another like this
- On a medicine's page: "Add another like this" opens Add medicine with everything copied (person, form, dose, schedule, times, food, colour) except the name, strength, stock and notes, which are empty.
- After saving a new medicine, the confirmation offers "Add another" which opens a fresh form for the same person with the same schedule pre-selected.

## Remember usual choices
- The Add medicine form starts with the last used person, form and "when to take" choice, instead of always Tablet and Any time.

## Don't
- Don't change `server/` or sync.
- No italic text.

## Check on the phone (list under Done)
- Type "met" in the name: Metformin is suggested; tapping fills it.
- With 10+ medicines, search finds one by part of its name.
- Add another like this copies the schedule but leaves the name empty.

## Commit
`Medicines: search and sort, name suggestions, add another like this`
