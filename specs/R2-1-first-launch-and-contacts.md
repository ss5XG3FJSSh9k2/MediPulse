# R2-1: First-launch setup and several emergency contacts

Saheel's request: the first launch should collect the person's own details and the people who can help in an emergency. Today the welcome screen asks only for a name, and each person can have only one emergency contact.

Do R1-2 and R1-4 first; this spec reuses their checks, chips, contact picker and call buttons.

## Part A: several emergency contacts per person

### Data
- `src/domain/types.ts`: add `emergencyContacts: { name: string; phone: string; relation: string }[]` to `HealthInfo` (empty list in `EMPTY_HEALTH`). At most 5.
- Keep `emergencyName` and `emergencyPhone`, always equal to the first contact (or empty). Older servers and older app versions only know those two fields, so they must stay filled in.
- `src/db/db.ts`: new migration v5: `ALTER TABLE profiles ADD COLUMN emergency_contacts TEXT NOT NULL DEFAULT '[]'`, then for every profile with a non-empty `emergency_name` or `emergency_phone`, set `emergency_contacts` to a one-item list with them (relation ""). Bump `user_version`.
- `src/db/repo.ts`: read and write the list (JSON text), and add it to `HEALTH_COLS`, `healthParams`, the profile row mapping, `changesSince`, `applyServerChanges`, backup export and restore.
- Relation is free text with chips: Spouse, Parent, Child, Brother/Sister, Friend, Neighbour, Other.

### Sync and the API
- `docs/openapi.yaml`: add to `Profile`: `emergencyContacts: { type: array, maxItems: 5, items: { type: object, required: [name, phone], properties: { name: { type: string, maxLength: 80 }, phone: { type: string, maxLength: 20 }, relation: { type: string, maxLength: 40 } } } }`. Keep `emergencyName` / `emergencyPhone` and describe them as "the first emergency contact, kept for older apps".
- `src/sync/api.ts` sends `emergencyContacts`.
- Pulling from a server that doesn't know the field yet (the field is missing in the response): **keep the phone's own list**, and only update its first contact from `emergencyName` / `emergencyPhone` if those changed. A pull must never wipe the list.
- Test against the running server (`http://192.168.1.17:8080` when Saheel has it running, or skip and note it): a sync that includes `emergencyContacts` must still return 200 on the current server. If it returns 400 because the server rejects unknown fields, stop and write it under Blocked: the server step below must be done first.

### Screens
- Health card: the emergency section becomes a list: each contact as a row (name, relation, number, edit and remove), plus "Add contact" (pick from contacts or type, with the R1-2 checks). Up to 5. Order can be changed (move up/down buttons are fine); the first is the main contact.
- Emergency card: a call button for every contact, main contact first and red, others in the normal style. The R1-4 long-press menu lists all contacts plus 112.
- Lock-screen notification: shows the main contact; its Call action calls the main contact.

## Part B: first-launch setup (`src/app/welcome.tsx`)

Steps, each on its own screen with a progress line ("Step 2 of 4"), Back and Next, and a "Skip for now" link on steps 2 and 3:
1. **You**: name (required, R1-2 name rule). Optional date of birth.
2. **Health basics**: blood group chips, allergies and conditions with the R1-2 chips and checks. One line explaining why: "Shown on your emergency card, so others can help you."
3. **Emergency contacts**: add 1 to 5 people (pick from contacts or type), with relation chips. Line: "These people can be called from your lock screen in an emergency."
4. **Reminders**: the existing notification and exact-alarm permission step.
- At the end, save everything to the "Me" profile and go to Today.
- If step 3 was skipped: a small card on Today, "Add an emergency contact" with an Add button and a close (x), shown until a contact is added or it is closed 3 times. Existing users who already finished onboarding and have no emergency contact also see this card.

## Server step for Tasneem (add to docs, don't build it here)
Append this to `docs/BACKEND-PROMPTS.md` as "Step 12: Several emergency contacts":

```
In server/ only: Flyway V2__emergency_contacts.sql adds to profiles: emergency_contacts JSON NOT NULL DEFAULT (JSON_ARRAY()).
ProfileEntity gets List<EmergencyContact> emergencyContacts (@JdbcTypeCode(SqlTypes.JSON)), EmergencyContact is a record
(name max 80 not blank, phone max 20 not blank, relation max 40). ProfileDto gets @Valid @Size(max = 5) List<EmergencyContactDto>
emergencyContacts (optional). In sync: if the incoming list is null (an older app), keep the stored list and only update
emergency_name / emergency_phone; if present, store it and set emergency_name / emergency_phone from its first item.
Pull and GET /api/profiles return the list. Match docs/openapi.yaml. Tests: a list round-trips; null keeps the stored list;
6 contacts gives 400. Do not run git commit.
```
Commit: `server: several emergency contacts per person`

## Don't
- Don't change `server/`.
- No location sharing yet (later spec).
- No italic text.

## Check on the phone (list under Done)
- Clear the app data (or reinstall) and go through the 4 steps; the emergency card shows everything entered.
- Add 3 contacts, make the second one main; the lock-screen notification calls the new main contact.
- Sync with the server: still works; after a pull the contacts are still there.
- Existing data: the old single emergency contact shows up as the first contact after the update.

## Commit
`First launch asks for health basics and emergency contacts; several contacts per person`
