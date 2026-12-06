# R1-1: Forms and input

From Saheel's phone test (Galaxy F41, 6 Dec 2026).

## Problems
1. The keyboard covers the field being typed in, and the Save button at the bottom. On longer forms the lower fields can't be reached.
2. On Account and sync, the password can't be seen while typing.
3. The number steppers (dose amount, every N days, and any other `Stepper`) only change by +/-; getting to 7 or 30 takes many taps.

## Do

### Keyboard
- Read the Expo SDK 58 keyboard guide first: https://docs.expo.dev/guides/keyboard-handling/ (and the versioned docs for SDK 58). The app has `edgeToEdgeEnabled=true`, so plain `adjustResize` is not enough.
- Install `react-native-keyboard-controller` with `npx expo install react-native-keyboard-controller`, wrap the app in its `KeyboardProvider` in `src/app/_layout.tsx`.
- In `Screen` (`src/ui/components.tsx`): when `scroll` is true, use `KeyboardAwareScrollView` instead of `ScrollView` (keep `keyboardShouldPersistTaps="handled"`), with enough `bottomOffset` that the focused field sits above the keyboard with a little gap. Keep the `footer` (the Save buttons) visible right above the keyboard while it is open (`KeyboardStickyView` or the library's recommended way).
- Check every form screen uses `Screen` and so gets this: medicine edit, health card (`src/app/health/[id].tsx`), log a reading, add record, appointment edit, Account and sync, profiles, welcome. Fix any that build their own ScrollView.
- Pressing the keyboard's Next moves to the next field where the screen has several text fields in a row (`returnKeyType="next"` and focus the next input); the last one uses `done`.

### Password eye
- On `src/app/sync.tsx`, the password field gets an eye button inside the field on the right. Tap toggles `secureTextEntry`. Icon `eye-outline` / `eye-off-outline`, accessibility label "Show password" / "Hide password". Starts hidden.
- Do it as an option on `Field` (for example `secureToggle`), so other password fields can reuse it.

### Typeable numbers
- `Stepper`: tapping the number turns it into a number input (numeric keyboard, value selected), so the user can type 7 or 30 directly. On blur or Done: parse, clamp to `min`/`max`, round to `step`'s precision, and call `onChange`. Empty or invalid input goes back to the old value. Keep the +/- buttons and the suffix.
- Decimal steppers (step 0.5 or 0.25, if any) accept a decimal point; whole-number ones get the number pad without a point.

## Don't
- Don't change `server/`, the database, or sync.
- No italic text.

## Check on the phone (list these under Done for Saheel)
- Medicine edit: tap Notes at the bottom; it and Save medicine stay above the keyboard.
- Health card: the doctor and emergency fields are reachable while typing.
- Account and sync: eye button shows and hides the password.
- Dose amount: tap the number, type 7, press Done; it shows 7.

## Commit
`Forms: keep fields above the keyboard, show password, type into number steppers`
