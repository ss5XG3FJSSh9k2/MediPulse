# R1-4: Emergency access

From Saheel's phone test. The emergency card works, but you have to go Health, then Emergency card. In an emergency it must be one tap away.

## Do

### Emergency button on every tab
- In the header area of all five tabs (Today, Medicines, Health, History, Settings): a round red button, top right, with a medical icon (`medkit` or similar Ionicon) and accessibility label "Emergency card". Same size and place on every tab (put it in the tabs layout or one shared header component, not five copies).
- Tap: opens the emergency card of the selected person (`/emergency/[id]`). If there are several people, the card has the person switcher at the top so you can change person without going back.
- Long press: shows "Call {emergency contact name}" and "Call 112" as a quick action sheet. If there is no emergency contact, only "Call 112".

### Clearer call buttons (`src/app/emergency/[id].tsx`)
- Labels say who it is: "Call {name} (emergency contact)" and "Call Dr. {name}". Add "Dr." only if the name doesn't already start with "Dr". If the name is empty: "Call emergency contact" / "Call doctor".
- Under each button, in small text, the number itself, so it can be read out or dialled from another phone.
- If no emergency contact is set, show a "Add an emergency contact" button that opens the health card, instead of a call button.

### Same medicine listed once
- The emergency card's Current medicines, the lock-screen notification text ("Takes: …") and the shared card text: list each medicine name once (case-insensitive), keeping the first one's dose text. Two "Freedays" rows become one.

### Call button on the lock-screen notification (`src/notify/reminders.ts`, around the medical info notification)
- Add a notification action "Call {name}" when an emergency contact phone is set. Tapping it opens the phone dialer with that number (it must open the dialer, not place the call itself, so no CALL_PHONE permission). Check in the SDK 58 `expo-notifications` docs how to handle an action that opens a URL or the app; if the dialer can't be opened straight from the lock screen, open the emergency card screen and start the dial from there.
- Keep the notification text short: "Blood A+ · Allergic to: Penicillin · Contact: Vcn 98765 43210".

## Don't
- Don't change `server/` or sync.
- No italic text.

## Check on the phone (list under Done)
- The red button is on all five tabs and opens the emergency card.
- Long press shows the call choices.
- Lock the phone with "Show on lock screen" on: the notification has a Call action that reaches the dialer.
- Two medicines with the same name show once on the card and the notification.

## Commit
`Emergency: one-tap button on every tab, clearer call buttons, call from the lock screen`
