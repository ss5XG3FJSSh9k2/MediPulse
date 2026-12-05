# Collecting photos of BP and sugar machines

This is how to get the photos that train Medic's "scan the machine" feature. Use a **Google Form** with a file-upload question, **not a shared doc**: in a doc, everyone can see everyone else's readings. Form uploads go privately to your Google Drive.

## The form (copy into Google Forms)

**Title:** Help build Medic: photo of your BP or sugar machine

**Description:**
> Medic is a free student-built app that reminds you to take medicines and keeps your BP and sugar readings. We are teaching it to read the numbers from a photo of the machine, so people don't have to type them. Please send a photo of your machine's screen right after a reading. Only the screen: no faces, names or papers. It takes 1 minute. Thank you!

**Questions:**

1. **Which machine?** (multiple choice, required)
   - Blood pressure monitor
   - Sugar (glucose) meter
2. **Photo of the screen** (file upload, required, images only, max 3 files, max 10 MB each)
   Help text: *Take it right after the reading, with the numbers clearly visible. Different light and angles are welcome.*
3. **Brand and model** (short answer, required)
   Help text: *Written on the machine, e.g. "Omron HEM-7120", "Dr Trust 118", "Accu-Chek Active". If you can't find it, write the brand.*
4. **BP only: upper number (systolic)** (short answer, number 50–260)
5. **BP only: lower number (diastolic)** (short answer, number 30–160)
6. **BP only: pulse** (short answer, number 25–250, optional)
7. **Sugar only: reading in mg/dL** (short answer, number 20–600)
8. **Anything else on the screen?** (checkboxes, optional): Date/time · Memory / average · Error or symbol · Units in mmol/L · Nothing else
9. **Light** (multiple choice): Daylight · Room light · Dim · Phone flash
10. **Consent** (checkbox, required)
    > I took this photo myself. It shows only a device screen and no personal details. I allow Saheel (Medic) to use it to build and test the app's reading feature, including training a model, and to delete it if I ask by emailing saheelwww@gmail.com.

Settings: **Collect email addresses: OFF.** File-upload questions need the person to sign in to Google, and Google Forms usually adds the uploader's name to the uploaded file names. So **rename every file to a random id** before training (step 1 of MODEL-PLAN), and say in the description that the photo goes to your Drive.

## Rules for the data

- **Correct labels are everything.** The typed numbers must exactly match the screen. Check every response, and delete any photo whose numbers don't match or are unreadable.
- **No personal data.** Delete photos that show a face, name, ID, prescription or report. Rename files to random ids (the script in MODEL-PLAN does this).
- **Variety:** at least 8–10 different machine models, a mix of daylight, room light, dim light and flash, straight and tilted, from several phones.
- **Target:** about 300–500 photos to start, and at least 30 per common model (Omron, Dr Trust, Accu-Chek, Contour, OneTouch). More is better.
- **Keep it private:** the Drive folder is shared with no one, and you never publish photos.

## Where to ask

- Family and relatives first. Most homes with someone over 40 have one of these machines.
- Classmates at CMREC and CMRTC: "ask your parents for one photo".
- College WhatsApp groups, with the form link and the one-line reason.
- Hexart cohort peers.

## Inside the app later

Every reading someone confirms in Medic with a photo attached ("Photo of the machine" on the Log a reading screen) is also a correctly labelled example. A future version can ask "Help improve scanning? Share this photo anonymously" (off by default, opt-in each time).
