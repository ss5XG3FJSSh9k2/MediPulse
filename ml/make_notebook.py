"""Builds ml/train_sevenseg.ipynb (run: python ml/make_notebook.py). Edit cells here, not in the .ipynb."""
import json
from pathlib import Path

cells = []


def md(text):
    cells.append({"cell_type": "markdown", "metadata": {}, "source": text.strip("\n").splitlines(keepends=True)})


def code(text):
    cells.append({"cell_type": "code", "metadata": {}, "execution_count": None, "outputs": [],
                  "source": text.strip("\n").splitlines(keepends=True)})


md("""
# Medic: train the "scan the machine" model

This notebook trains a small model that finds **seven-segment digits** on BP monitors and sugar meters, checks how
well it reads full readings, and exports **`sevenseg_int8.tflite`** for the Medic app (offline, on the phone).

**How to use:** Runtime → Change runtime type → **T4 GPU**, then Runtime → **Run all**. Stay for the first minute: a Google
pop-up asks to connect your Drive. Click **Allow**. After that it runs by itself (about 1–2 hours) and saves everything to
**Drive › Medic** as it goes, so nothing is lost if Colab disconnects.
Sections 3 and 4 are optional: skip them until you have the data.

| Section | What it does |
|---|---|
| 1 | Install tools, get the Medic code |
| 2 | Make synthetic LCD images (teaches digit shapes) |
| 3 | (Optional) Add public labelled datasets from Roboflow |
| 4 | (Optional) Load your own Google Form photos for the real test |
| 5 | Train YOLOv8n |
| 6 | Measure: digit mAP and **full-reading accuracy** |
| 7 | Export TFLite int8 and save to Drive |

Classes: `0`–`9` are digits, `10` is `display` (the LCD area).
""")

md("## 1. Setup")
code("""
!pip -q install ultralytics roboflow opencv-python-headless
!git clone -q https://github.com/ss5XG3FJSSh9k2/MediPulse.git Medic || (cd Medic && git pull -q)
import sys, os, json, csv, random, shutil
from pathlib import Path
sys.path.insert(0, 'Medic/ml')
from sevenseg_post import read_display, yolo_to_dets
NAMES = [str(i) for i in range(10)] + ['display']
WORK = Path('/content/work'); WORK.mkdir(exist_ok=True)
# Connect Drive now, while you are watching (it needs one Allow click). Training results are saved straight into
# Drive › Medic, so a disconnect or timeout never loses the model.
from google.colab import drive
drive.mount('/content/drive')
DRIVE = Path('/content/drive/MyDrive/Medic'); (DRIVE / 'models').mkdir(parents=True, exist_ok=True)
print('ok, saving to', DRIVE)
""")

md("""
## 2. Synthetic data
Draws BP-monitor and glucometer screens with ghost segments, a clock row, labels, tilt, blur, glare and JPEG noise.
The second command checks the reading logic on the true boxes (it should be about 100%).
""")
code("""
!python Medic/ml/synth_sevenseg.py --out /content/work/synth --count 6000 --seed 1
!python Medic/ml/check_post.py /content/work/synth
""")
code("""
# Look at a few synthetic images with their boxes.
import cv2, glob, matplotlib.pyplot as plt
files = sorted(glob.glob('/content/work/synth/images/train/*.jpg'))[:8]
fig, axes = plt.subplots(2, 4, figsize=(16, 8))
for ax, f in zip(axes.ravel(), files):
    img = cv2.cvtColor(cv2.imread(f), cv2.COLOR_BGR2RGB); h, w = img.shape[:2]
    for line in open(f.replace('/images/', '/labels/').replace('.jpg', '.txt')):
        c, x, y, bw, bh = map(float, line.split())
        cv2.rectangle(img, (int((x-bw/2)*w), int((y-bh/2)*h)), (int((x+bw/2)*w), int((y+bh/2)*h)),
                      (255, 0, 0) if c == 10 else (0, 200, 0), 2)
    ax.imshow(img); ax.axis('off')
plt.show()
""")

md("""
## 3. (Optional) Public datasets from Roboflow Universe
Get a free API key at roboflow.com → Settings → API. **Check each dataset's licence on its page** before using it
(for example CC BY 4.0 means: credit the author in your README). Set the version number shown on each dataset page.
Class names are mapped to ours (`0`–`9`, `display`); anything else is dropped.

The University of Oxford also published real BP and glucometer photos
(https://eng.ox.ac.uk/lcmt/resources/resources-seven-segment). Download them by hand and use them as an **extra
test set** in section 4 (cite their paper).
""")
code("""
USE_ROBOFLOW = False   # set True after adding your key
DATASETS = [
    # (workspace, project, version or None for the latest). Check each licence on its page.
    ('medicaldevice', 'medical_readings', None),           # BP + sugar screens, seven-segment digits
    ('glucometerocr', 'glucometer', None),                 # glucometer screens, CC BY 4.0
    ('final-project-cwtfb', 'blood-pressure-monitor-display', None),
]
public_dirs = []
if USE_ROBOFLOW:
    from getpass import getpass
    from roboflow import Roboflow
    rf = Roboflow(api_key=getpass('Roboflow API key: '))
    for ws, proj, ver in DATASETS:
        try:
            p = rf.workspace(ws).project(proj)
            if ver is None:
                ver = max(int(str(v.version).split('/')[-1]) for v in p.versions())
            ds = p.version(ver).download('yolov8', location=f'/content/work/rf/{proj}')
            public_dirs.append(Path(ds.location))
            print('downloaded', proj, 'version', ver)
        except Exception as e:
            print('skipped', proj, '->', e)
""")
code("""
import yaml
WORDS = {'zero':0,'one':1,'two':2,'three':3,'four':4,'five':5,'six':6,'seven':7,'eight':8,'nine':9}
def map_name(n):
    s = str(n).strip().lower()
    if s in [str(i) for i in range(10)]: return int(s)
    if s in WORDS: return WORDS[s]
    if s.startswith('digit') and s[-1].isdigit(): return int(s[-1])
    if s in ('display', 'lcd', 'screen'): return 10
    return None

def import_yolo(src: Path, dst: Path, prefix: str):
    names = yaml.safe_load(open(src / 'data.yaml'))['names']
    if isinstance(names, dict): names = [names[k] for k in sorted(names)]
    mapping = {i: map_name(n) for i, n in enumerate(names)}
    print(prefix, 'classes:', {names[i]: m for i, m in mapping.items()})
    n = 0
    for split_src, split_dst in (('train', 'train'), ('valid', 'val'), ('test', 'val')):
        for img in (src / split_src / 'images').glob('*'):
            lab = src / split_src / 'labels' / (img.stem + '.txt')
            if not lab.exists(): continue
            out = []
            for line in lab.read_text().splitlines():
                p = line.split()
                if len(p) != 5: continue          # skip polygons
                m = mapping.get(int(p[0]))
                if m is not None: out.append(' '.join([str(m)] + p[1:]))
            if not out: continue
            (dst/'images'/split_dst).mkdir(parents=True, exist_ok=True); (dst/'labels'/split_dst).mkdir(parents=True, exist_ok=True)
            shutil.copy(img, dst/'images'/split_dst/f'{prefix}_{img.name}')
            (dst/'labels'/split_dst/f'{prefix}_{img.stem}.txt').write_text('\\n'.join(out) + '\\n')
            n += 1
    print(prefix, 'images imported:', n)

ALL = WORK / 'all'
if ALL.exists(): shutil.rmtree(ALL)
shutil.copytree(WORK / 'synth' / 'images', ALL / 'images'); shutil.copytree(WORK / 'synth' / 'labels', ALL / 'labels')
for d in public_dirs: import_yolo(d, ALL, d.name)
(WORK / 'data.yaml').write_text(yaml.safe_dump({'path': str(ALL), 'train': 'images/train', 'val': 'images/val', 'names': NAMES}))
print(open(WORK / 'data.yaml').read())
""")

md("""
## 4. (Optional) Your own photos: the real test
From the Google Form (see `docs/DATA-COLLECTION.md`): put the renamed photos in Drive at `Medic/real/images/` and a
`Medic/real/labels.csv` with columns `file,kind,sys,dia,pulse,sugar` (kind is `bp` or `sugar`).
These photos are **only for testing** (they have numbers, not boxes), so the score is honest.
""")
code("""
USE_REAL = False
REAL = None
if USE_REAL:
    REAL = DRIVE / 'real'
    print(len(list((REAL / 'images').glob('*'))), 'photos')
""")

md("""
## 5. Train
YOLOv8n is small and fast on phones. **`fliplr=0`**: mirrored digits are different digits (2 and 5), so no flipping.
""")
code("""
from ultralytics import YOLO
model = YOLO('yolov8n.pt')
results = model.train(
    data=str(WORK / 'data.yaml'), imgsz=640, epochs=80, patience=20, batch=32,
    fliplr=0.0, flipud=0.0, degrees=8, perspective=0.0005, hsv_v=0.5, mosaic=1.0,
    project=str(DRIVE / 'runs'), name='sevenseg', exist_ok=True, save_period=10,
)
best = DRIVE / 'runs' / 'sevenseg' / 'weights' / 'best.pt'
print(best)
""")

md("## 6. Measure")
code("""
model = YOLO(str(best))
metrics = model.val(data=str(WORK / 'data.yaml'), imgsz=640)
print('digit mAP50:', round(metrics.box.map50, 3), ' mAP50-95:', round(metrics.box.map, 3))
""")
code("""
def detect(path, conf=0.25):
    r = model.predict(str(path), imgsz=640, conf=conf, verbose=False)[0]
    h, w = r.orig_shape
    out = []
    for b, c, s in zip(r.boxes.xywh.tolist(), r.boxes.cls.tolist(), r.boxes.conf.tolist()):
        out.append({'cls': NAMES[int(c)], 'x': b[0] / w, 'y': b[1] / h, 'w': b[2] / w, 'h': b[3] / h, 'conf': s})
    return out

def full_reading_accuracy(rows, image_dir, show_misses=6):
    ok = 0; misses = []; by = {}
    for r in rows:
        res = read_display(detect(image_dir / r['file']), r['kind'])
        if r['kind'] == 'bp':
            want = (int(r['sys']), int(r['dia']), int(r['pulse'])) if r.get('pulse') else (int(r['sys']), int(r['dia']))
            got = (res.get('sys'), res.get('dia'), res.get('pulse'))[:len(want)]
        else:
            want, got = int(r['sugar']), res.get('value')
        good = res.get('kind') == r['kind'] and got == want
        ok += good
        key = r.get('device') or r['kind']
        by.setdefault(key, [0, 0]); by[key][0] += good; by[key][1] += 1
        if not good: misses.append((r['file'], want, got))
    print(f'full readings right: {ok}/{len(rows)} = {100*ok/max(1,len(rows)):.1f}%')
    for k, (a, n) in sorted(by.items()): print(f'  {k}: {a}/{n}')
    for m in misses[:show_misses]: print('  miss:', m)

# Synthetic validation images
syn_rows = [r for r in csv.DictReader(open(WORK / 'synth' / 'readings.csv')) if (WORK/'synth'/'images'/'val'/r['file']).exists()]
full_reading_accuracy(syn_rows, WORK / 'synth' / 'images' / 'val')
# Your real photos (the number that matters)
if REAL: full_reading_accuracy(list(csv.DictReader(open(REAL / 'labels.csv'))), REAL / 'images')
""")

md("""
## 7. Export for the app
int8 TFLite is about 3–5 MB. Copy it to `assets/models/sevenseg_int8.tflite` in the Medic repo.
""")
code("""
path = model.export(format='tflite', int8=True, imgsz=640, data=str(WORK / 'data.yaml'))
print(path)
try:
    out = DRIVE / 'models'
    tfl = next(Path(path).parent.rglob('*int8*.tflite')) if Path(path).is_dir() else Path(path)
    shutil.copy(tfl, out / 'sevenseg_int8.tflite')
    shutil.copy(best, out / 'sevenseg_best.pt')
    print('saved to Drive:', out)
except Exception as e:
    print('Drive copy skipped:', e)
""")

md("""
## Next
- Ship only when full-reading accuracy on **your real photos** is about 95% or more. The app still asks the user to
  confirm every reading.
- Write the numbers into `docs/MODEL-PLAN.md` (dataset sizes, mAP, accuracy per machine), and keep the misses as hard examples.
- In the app: load the `.tflite`, run it on the cropped camera frame, and pass the boxes to `readDisplay()` in
  `src/domain/sevenseg.ts`. It's the same logic as `ml/sevenseg_post.py`.
""")

nb = {
    "cells": cells,
    "metadata": {
        "accelerator": "GPU",
        "colab": {"provenance": [], "gpuType": "T4"},
        "kernelspec": {"display_name": "Python 3", "name": "python3"},
        "language_info": {"name": "python"},
    },
    "nbformat": 4,
    "nbformat_minor": 0,
}
out = Path(__file__).parent / "train_sevenseg.ipynb"
out.write_text(json.dumps(nb, indent=1, ensure_ascii=False) + "\n")
print("wrote", out)
