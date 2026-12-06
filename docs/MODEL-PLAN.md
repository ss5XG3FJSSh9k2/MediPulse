# Scan the machine: reading BP and sugar screens from a photo

**Goal:** the user points the camera at their BP monitor or glucometer. Medic fills in the numbers (systolic, diastolic and pulse, or sugar), and the user confirms before saving. It runs offline on the phone.

**Why not normal OCR:** home machines show **seven-segment digits** (calculator-style). General OCR (ML Kit, Tesseract, EasyOCR) often misreads them. Research shows small object-detection models trained on seven-segment digits read them very accurately on phones. For example, an EfficientDet-Lite model scored 100% on a 104-image test set (arXiv 2210.01325), and another phone model was right 98.2% of the time (AMIA 2017). Most BP monitors and glucometers use these displays and very few can send data to a phone.

This is a good AI & ML portfolio project: real data collection, labelling, training, mobile deployment and an evaluation table.

## The pipeline

```
photo ──► 1. find the display ──► 2. find each digit (box + class 0–9) ──► 3. group digits into numbers ──► 4. assign roles ──► 5. user confirms
          (crop the LCD)            (one detector does 1+2)                     (by rows / size)              (SYS / DIA / PULSE / SUGAR)
```

1. **Display + digits:** one detector with 11 classes: the digits `0`–`9` plus `display` (the LCD area). Model: **EfficientDet-Lite0/1 or YOLOv8n**, exported to **TFLite int8** (about 3–5 MB).
2. **Grouping:** cluster digit boxes into rows (similar y-centre, similar height). Within a row, sort by x and join the digits into a number.
3. **Roles:**
   - BP monitors almost always show systolic on the top row (biggest digits), diastolic in the middle and pulse at the bottom (smallest).
   - Glucometers show one big number, the reading.
   - Ignore rows that look like time or date (contain `:` or are next to the clock area), and numbers outside sane ranges (sys 50–260, dia 30–160, pulse 25–250, sugar 20–600).
4. **Confidence:** if any digit's confidence is under 0.6, or the rows don't fit the pattern, show the numbers in **amber**: "Please check these". The user always confirms. Nothing saves silently.

## Step by step

### 1. Data (2–3 weeks, in parallel with other work)
- Collect photos with the Google Form in `DATA-COLLECTION.md`. Target 300–500 real photos across at least 8 models.
- Download the Drive folder and **rename every file to a random id** (the form puts uploaders' names in file names). Keep the label table (`id, device, sys, dia, pulse, sugar, light`) as `labels.csv` with no names in it.
- **Synthetic data** (`ml/synth_sevenseg.py`, built): draws BP and glucometer screens segment by segment, with ghost segments, a clock row, labels, a device bezel, tilt, perspective, blur, glare, noise and JPEG artefacts, and writes YOLO labels plus the true readings. About 6,000 images teach the digit shapes; the real photos teach real life.
- **Public datasets**: see [Public datasets](#public-datasets) below. They add real photos without waiting for the form.
- Split by **machine model**, not by photo: 70% train / 15% validation / 15% test, with at least 2 models appearing only in test. This shows whether it works on machines it has never seen.

### 2. Labelling (about 1 week)
- Tool: **Label Studio** (free, local) or **Roboflow** (free tier). Draw a box for the display and one box per digit with its class.
- Export in YOLO or COCO format.
- Keep the typed numbers from the form as the **ground truth for the whole reading**. This is how you check the end-to-end result.

### 3. Training (a few days, Google Colab free GPU or Kaggle)
- Notebook `ml/train_sevenseg.ipynb` (built; open it in Colab with a T4 GPU and Run all; click Allow on the Drive pop-up in the first minute, and it saves runs and the model to Drive › Medic as it goes):
  - starts from COCO-pretrained YOLOv8n;
  - trains on synthetic data plus any public datasets you turn on, and tests on your own photos;
  - no left-right flips (a mirrored 2 looks like a 5);
  - augment with brightness/contrast, motion blur, perspective ±15°, glare blobs and JPEG compression.
- **Metrics to report:**
  - digit mAP@0.5;
  - **full-reading accuracy** (all numbers correct), which is the one users feel;
  - accuracy per machine model and per light condition.
- **Target before shipping:** at least 95% full-reading accuracy on the test split, and every miss caught by the confirm step.

### 4. On the phone
- Export `sevenseg_int8.tflite` and put it in `assets/models/`.
- Run it with **react-native-fast-tflite** (needs a development build; check it supports the Expo SDK in use), or with a small local Expo module in Kotlin using `org.tensorflow:tensorflow-lite`, like the `page-ocr` module in Studyish.
- Screen **Scan the machine**: a live camera (`expo-camera`) with a frame guide ("fit the screen inside the box"), take the picture, run the model on the crop, then open the Log a reading form with the values filled in and the photo attached.
- Keep the post-processing (steps 2–4) in `src/domain/sevenseg.ts` as pure TypeScript, unit-tested with digit boxes saved from real photos.

### 5. Getting better over time
- Each confirmed reading where the user corrected a number is a hard example. Later, with opt-in, users can share these anonymously to retrain.
- Track the reading accuracy per app version, and roll back if it drops.

## Public datasets

Free labelled photos you can add before your own collection is ready. **Open each page and check its licence before
using it**, and credit the authors in the README and the dataset card. The notebook downloads the Roboflow ones with
your free API key and maps their class names to ours (`0`–`9`, `display`); anything it can't map is dropped.

| Dataset | What's in it | Licence | Use |
|---|---|---|---|
| [medical_readings](https://universe.roboflow.com/medicaldevice/medical_readings) (Roboflow Universe, Medicaldevice) | BP and sugar screens with seven-segment digit boxes | check page | train |
| [Glucometer](https://universe.roboflow.com/glucometerocr/glucometer) (Roboflow Universe, GlucometerOCR) | glucometer screens with digit boxes | CC BY 4.0 (credit the authors) | train |
| [blood-pressure-monitor-display](https://universe.roboflow.com/final-project-cwtfb/blood-pressure-monitor-display) (Roboflow Universe) | BP monitor displays | check page | train |
| [Oxford seven-segment resources](https://eng.ox.ac.uk/lcmt/resources/resources-seven-segment) (University of Oxford) | real photos of glucometers and BP monitors taken with several phones, plus a synthetic digit set | see page; cite the paper | **test only** |

- Oxford paper to cite: Finnegan et al., "Automated method for detecting and reading seven-segment digits from images
  of blood glucose metres and blood pressure monitors", Journal of Medical Engineering & Technology, 2019
  (doi 10.1080/03091902.2019.1673844).
- Keep the Oxford photos and your own Google Form photos **out of training**. They are the honest test: machines and
  phones the model has never seen.
- Skip paid sets (for example DataCluster Labs on Roboflow); they need a licence for this kind of use.
- Write down which datasets and versions each model was trained on (the notebook prints them).

## What's built so far

| Piece | File | Status |
|---|---|---|
| Post-processing (digits to numbers to BP or sugar) | `src/domain/sevenseg.ts`, tested in `domain.test.ts` | done |
| Same logic in Python for the notebook | `ml/sevenseg_post.py` | done |
| Synthetic data generator | `ml/synth_sevenseg.py` | done |
| Post-processing check on true synthetic boxes | `ml/check_post.py` | 6,000/6,000 (100%) |
| Training notebook | `ml/train_sevenseg.ipynb` (made by `ml/make_notebook.py`) | done; dry run passes, full training not run yet |
| Your own photos | Google Form, `DATA-COLLECTION.md` | to collect |
| Scan screen in the app | `src/app/vitals/scan.tsx`, `src/scan/reader.ts` | camera, frame guide and confirm step built; reads automatically once a detector is plugged in with `setDetector()` |
| Model in the app | `react-native-fast-tflite` (development build) or a small Kotlin module | after the model passes the target on real photos |

## Risks and how they are handled

| Risk | Handling |
|---|---|
| Glare on the LCD | Frame guide plus a tip to tilt the phone slightly. Glare augmentation in training. Low confidence goes to amber. |
| New machine layout | Range checks and row logic. Ask the user to confirm the roles. Collect that model's photos for the next version. |
| Misread digit saved | Never auto-save. Show the photo next to the numbers on the confirm screen. |
| Privacy of photos | Stay on the phone. Training data only by consent (form or opt-in). No faces or names. |
| mmol/L glucometers | Detect the "mmol/L" text or a decimal point. Convert ×18 to mg/dL and show both. |

## Deliverables for the portfolio
- A dataset card (how many photos, which machines, how they were labelled, consent).
- The training notebook with the metrics table and confusion matrix.
- A short demo video: scan, confirm, saved, and the chart updates.
- A README section: problem, approach, results, limits.
