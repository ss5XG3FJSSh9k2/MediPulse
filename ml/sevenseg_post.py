"""Python copy of src/domain/sevenseg.ts: digit boxes -> BP or sugar reading.

Used by the notebook to measure full-reading accuracy. Keep it in step with the TypeScript version
(the app uses that one). Detections: dicts with cls ("0".."9" or "display"), x, y, w, h (centre format), conf.
"""
from __future__ import annotations

MIN_DIGIT_CONF = 0.25
CHECK_CONF = 0.6
RANGES = {"sys": (50, 260), "dia": (30, 160), "pulse": (25, 250), "sugar": (20, 600)}


def _in(v, r):
    return r[0] <= v <= r[1]


DISPLAY_MARGIN = 0.1  # detectors often draw the display box a little tight


def _inside(d, box):
    return (abs(d["x"] - box["x"]) <= box["w"] * (0.5 + DISPLAY_MARGIN)
            and abs(d["y"] - box["y"]) <= box["h"] * (0.5 + DISPLAY_MARGIN))


def group_numbers(dets):
    displays = sorted([d for d in dets if d["cls"] == "display"], key=lambda d: -d["conf"])
    digits = [d for d in dets if d["cls"] in "0123456789" and len(d["cls"]) == 1 and d["conf"] >= MIN_DIGIT_CONF]
    if displays:
        ins = [d for d in digits if _inside(d, displays[0])]
        if ins:
            digits = ins
    digits = sorted(digits, key=lambda d: -d["conf"])
    kept = []
    for d in digits:
        if not any(abs(k["x"] - d["x"]) < min(k["w"], d["w"]) * 0.5 and abs(k["y"] - d["y"]) < min(k["h"], d["h"]) * 0.5 for k in kept):
            kept.append(d)
    kept.sort(key=lambda d: d["y"])
    rows = []
    for d in kept:
        placed = False
        for r in rows:
            ry = sum(x["y"] for x in r) / len(r)
            rh = sum(x["h"] for x in r) / len(r)
            if abs(d["y"] - ry) < rh * 0.5 and rh * 0.6 < d["h"] < rh / 0.6:
                r.append(d)
                placed = True
                break
        if not placed:
            rows.append([d])
    numbers = []
    for row in rows:
        row.sort(key=lambda d: d["x"])
        cur = [row[0]]

        def flush(c):
            text = "".join(x["cls"] for x in c)
            numbers.append({
                "value": int(text), "text": text,
                "x": sum(x["x"] for x in c) / len(c), "y": sum(x["y"] for x in c) / len(c),
                "h": sum(x["h"] for x in c) / len(c), "conf": min(x["conf"] for x in c),
            })

        for i in range(1, len(row)):
            prev, d = row[i - 1], row[i]
            gap = d["x"] - d["w"] / 2 - (prev["x"] + prev["w"] / 2)
            if gap > (prev["w"] + d["w"]) / 2 * 0.8:
                flush(cur)
                cur = [d]
            else:
                cur.append(d)
        flush(cur)
    return sorted(numbers, key=lambda n: (n["y"], n["x"]))


def read_bp(nums):
    c = [n for n in nums if 2 <= len(n["text"]) <= 3]
    for i, s in enumerate(c):
        if not _in(s["value"], RANGES["sys"]):
            continue
        for j in range(i + 1, len(c)):
            d = c[j]
            if d["y"] <= s["y"] or not _in(d["value"], RANGES["dia"]) or d["value"] >= s["value"]:
                continue
            if d["h"] < s["h"] * 0.5:
                continue
            pulse = next((p for p in c[j + 1:] if p["y"] > d["y"] and _in(p["value"], RANGES["pulse"])), None)
            conf = min(s["conf"], d["conf"], pulse["conf"] if pulse else 1)
            return {"kind": "bp", "sys": s["value"], "dia": d["value"], "pulse": pulse["value"] if pulse else None, "conf": conf}
    return None


def read_sugar(nums):
    c = sorted([n for n in nums if 2 <= len(n["text"]) <= 3 and _in(n["value"], RANGES["sugar"])], key=lambda n: -n["h"])
    if not c:
        return None
    return {"kind": "sugar", "value": c[0]["value"], "conf": c[0]["conf"]}


def read_display(dets, device="auto"):
    nums = group_numbers(dets)
    if not nums:
        return {"kind": "none"}
    if device == "bp":
        return read_bp(nums) or {"kind": "none"}
    if device == "sugar":
        return read_sugar(nums) or {"kind": "none"}
    return read_bp(nums) or read_sugar(nums) or {"kind": "none"}


def yolo_to_dets(lines, names=None):
    """YOLO label lines (class xc yc w h [conf]) -> detections. Class 10 is the display."""
    out = []
    for line in lines:
        p = line.split()
        if len(p) < 5:
            continue
        c = int(float(p[0]))
        out.append({"cls": "display" if c == 10 else str(c), "x": float(p[1]), "y": float(p[2]),
                    "w": float(p[3]), "h": float(p[4]), "conf": float(p[5]) if len(p) > 5 else 1.0})
    return out
