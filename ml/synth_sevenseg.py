"""Synthetic seven-segment training images for Medic's "scan the machine" model.

Draws BP-monitor and glucometer LCD screens (with faint "ghost" segments, labels, a clock row),
pastes them on a random background, then adds tilt, blur, glare, noise and JPEG artefacts.
Writes images + YOLO labels:  class x_center y_center width height  (all 0..1)

Classes: 0-9 = digits, 10 = display.

Usage:
    python ml/synth_sevenseg.py --out data/synth --count 5000 --seed 1
"""
from __future__ import annotations

import argparse
import math
import random
from pathlib import Path

import cv2
import numpy as np

CLASS_DISPLAY = 10

# Segment order: a (top), b (top right), c (bottom right), d (bottom), e (bottom left), f (top left), g (middle)
SEGMENTS = {
    "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc",
    "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg",
}


def segment_polys(x: float, y: float, w: float, h: float, t: float, slant: float):
    """Polygons for the 7 segments of a digit whose box starts at (x, y)."""
    hh = h / 2

    def horiz(cy):
        return [(x + t / 2, cy), (x + t, cy - t / 2), (x + w - t, cy - t / 2), (x + w - t / 2, cy),
                (x + w - t, cy + t / 2), (x + t, cy + t / 2)]

    def vert(cx, y0, y1):
        return [(cx, y0 + t / 2), (cx + t / 2, y0 + t), (cx + t / 2, y1 - t), (cx, y1 - t / 2),
                (cx - t / 2, y1 - t), (cx - t / 2, y0 + t)]

    polys = {
        "a": horiz(y + t / 2),
        "g": horiz(y + hh),
        "d": horiz(y + h - t / 2),
        "f": vert(x + t / 2, y, y + hh),
        "b": vert(x + w - t / 2, y, y + hh),
        "e": vert(x + t / 2, y + hh, y + h),
        "c": vert(x + w - t / 2, y + hh, y + h),
    }
    # Italic slant like most LCDs: shift points by their height.
    out = {}
    for k, pts in polys.items():
        out[k] = np.array([(px + slant * (y + h - py), py) for px, py in pts], dtype=np.float32)
    return out


def draw_number(img, text: str, x: float, y: float, h: float, on, ghost, boxes, rng: random.Random):
    """Draws digits right-aligned to x, shrunk if needed so they stay on the screen; returns the boxes."""
    wr, gr = rng.uniform(0.48, 0.58), rng.uniform(0.12, 0.2)
    slant = rng.uniform(0.0, 0.12)
    margin = img.shape[1] * 0.03
    fit = (x - margin) / (len(text) * (wr + slant) + (len(text) - 1) * gr)
    h = min(h, fit)
    w, gap, t = h * wr, h * gr, h * rng.uniform(0.1, 0.15)
    total = len(text) * w + (len(text) - 1) * gap
    cx = x - total
    for ch in text:
        polys = segment_polys(cx, y, w, h, t, slant)
        for seg, poly in polys.items():
            color = on if seg in SEGMENTS[ch] else ghost
            if color is not None:
                cv2.fillPoly(img, [poly.astype(np.int32)], color, lineType=cv2.LINE_AA)
        boxes.append((int(ch), cx - t * 0.2, y - t * 0.2, cx + w + slant * h + t * 0.2, y + h + t * 0.2))
        cx += w + gap
    return boxes


def lcd_colors(rng: random.Random):
    bg = rng.choice([(176, 190, 170), (200, 205, 195), (150, 170, 160), (215, 215, 210), (35, 45, 60), (170, 185, 200)])
    bg = tuple(int(np.clip(c + rng.randint(-15, 15), 0, 255)) for c in bg)
    dark_bg = sum(bg) < 300
    on = (230, 230, 220) if dark_bg else tuple(int(np.clip(c, 0, 255)) for c in (rng.randint(10, 50),) * 3)
    ghost = None
    if rng.random() < 0.6:
        k = rng.uniform(0.08, 0.2)
        ghost = tuple(int(b * (1 - k) + o * k) for b, o in zip(bg, on))
    return bg, on, ghost


def put_label(img, text, x, y, scale, color):
    cv2.putText(img, text, (int(x), int(y)), cv2.FONT_HERSHEY_SIMPLEX, scale, color, max(1, int(scale * 2)), cv2.LINE_AA)


def make_screen(rng: random.Random):
    """Returns (screen image, digit boxes, kind, values)."""
    kind = rng.choice(["bp", "bp", "sugar"])
    W, H = (rng.randint(380, 460), rng.randint(470, 560)) if kind == "bp" else (rng.randint(380, 480), rng.randint(260, 340))
    bg, on, ghost = lcd_colors(rng)
    img = np.full((H, W, 3), bg, dtype=np.uint8)
    boxes = []
    values = {}
    if kind == "bp":
        sys_v = rng.randint(85, 200)
        dia_v = rng.randint(max(40, sys_v - 90), max(45, min(130, sys_v - 20)))
        pulse = rng.randint(45, 130)
        values = {"sys": sys_v, "dia": dia_v, "pulse": pulse}
        if rng.random() < 0.6:  # clock row
            hh, mm = rng.randint(0, 23), rng.randint(0, 59)
            draw_number(img, f"{hh:02d}{mm:02d}", W * 0.55, H * 0.04, H * 0.07, on, ghost, boxes, rng)
        big = H * rng.uniform(0.22, 0.27)
        right = W * rng.uniform(0.78, 0.86)
        draw_number(img, str(sys_v), right, H * 0.15, big, on, ghost, boxes, rng)
        draw_number(img, str(dia_v), right, H * 0.15 + big * 1.18, big, on, ghost, boxes, rng)
        draw_number(img, str(pulse), right, H * 0.15 + big * 2.36, big * rng.uniform(0.45, 0.6), on, ghost, boxes, rng)
        put_label(img, "SYS", W * 0.04, H * 0.27, 0.6, on)
        put_label(img, "DIA", W * 0.04, H * 0.55, 0.6, on)
        put_label(img, "PUL/min", W * 0.04, H * 0.82, 0.5, on)
        put_label(img, "mmHg", W * 0.82, H * 0.32, 0.45, on)
    else:
        sugar = rng.randint(40, 480)
        values = {"sugar": sugar}
        big = H * rng.uniform(0.45, 0.55)
        draw_number(img, str(sugar), W * rng.uniform(0.72, 0.8), H * 0.2, big, on, ghost, boxes, rng)
        put_label(img, "mg/dL", W * 0.76, H * 0.75, 0.6, on)
        if rng.random() < 0.5:
            draw_number(img, f"{rng.randint(1, 12):02d}{rng.randint(1, 28):02d}", W * 0.45, H * 0.05, H * 0.1, on, ghost, boxes, rng)
    return img, boxes, kind, values


def background(rng: random.Random, size):
    W, H = size
    base = np.array([rng.randint(0, 255) for _ in range(3)], dtype=np.float32)
    img = np.ones((H, W, 3), np.float32) * base
    # Soft gradient + noise like a table or a hand.
    gx = np.linspace(0, 1, W)[None, :, None]
    gy = np.linspace(0, 1, H)[:, None, None]
    img += (gx * rng.uniform(-60, 60) + gy * rng.uniform(-60, 60))
    img += np.random.normal(0, rng.uniform(2, 12), img.shape)
    return np.clip(img, 0, 255).astype(np.uint8)


def compose(rng: random.Random, out_size=640):
    screen, boxes, kind, values = make_screen(rng)
    sh, sw = screen.shape[:2]
    # Device bezel around the LCD.
    pad = rng.randint(20, 70)
    body_color = rng.choice([(235, 235, 235), (40, 40, 45), (200, 210, 225), (230, 225, 215)])
    device = np.full((sh + 2 * pad, sw + 2 * pad, 3), body_color, dtype=np.uint8)
    device[pad:pad + sh, pad:pad + sw] = screen
    boxes = [(c, x0 + pad, y0 + pad, x1 + pad, y1 + pad) for c, x0, y0, x1, y1 in boxes]
    display_box = (CLASS_DISPLAY, pad, pad, pad + sw, pad + sh)

    canvas = background(rng, (out_size, out_size))
    dh, dw = device.shape[:2]
    scale = rng.uniform(0.45, 0.9) * out_size / max(dh, dw)
    tw, th = dw * scale, dh * scale
    ox = rng.uniform(0, out_size - tw)
    oy = rng.uniform(0, out_size - th)
    src = np.float32([[0, 0], [dw, 0], [dw, dh], [0, dh]])
    jitter = lambda: rng.uniform(-0.12, 0.12) * min(tw, th)  # noqa: E731
    dst = np.float32([[ox + jitter(), oy + jitter()], [ox + tw + jitter(), oy + jitter()],
                      [ox + tw + jitter(), oy + th + jitter()], [ox + jitter(), oy + th + jitter()]])
    # Small rotation.
    ang = math.radians(rng.uniform(-12, 12))
    c = dst.mean(axis=0)
    R = np.array([[math.cos(ang), -math.sin(ang)], [math.sin(ang), math.cos(ang)]], np.float32)
    dst = (dst - c) @ R.T + c
    M = cv2.getPerspectiveTransform(src, dst)
    warped = cv2.warpPerspective(device, M, (out_size, out_size), borderMode=cv2.BORDER_TRANSPARENT)
    mask = cv2.warpPerspective(np.full((dh, dw), 255, np.uint8), M, (out_size, out_size))
    canvas = np.where(mask[..., None] > 0, warped, canvas)

    def tbox(b):
        cls, x0, y0, x1, y1 = b
        pts = np.float32([[[x0, y0]], [[x1, y0]], [[x1, y1]], [[x0, y1]]])
        p = cv2.perspectiveTransform(pts, M).reshape(-1, 2)
        return cls, p[:, 0].min(), p[:, 1].min(), p[:, 0].max(), p[:, 1].max()

    all_boxes = [tbox(b) for b in boxes] + [tbox(display_box)]

    img = canvas.astype(np.float32)
    # Glare: a bright soft ellipse.
    if rng.random() < 0.5:
        g = np.zeros((out_size, out_size), np.float32)
        cv2.ellipse(g, (rng.randint(0, out_size), rng.randint(0, out_size)),
                    (rng.randint(40, 200), rng.randint(15, 80)), rng.uniform(0, 180), 0, 360, 1.0, -1)
        g = cv2.GaussianBlur(g, (0, 0), rng.uniform(15, 40))
        img += g[..., None] * rng.uniform(60, 160)
    # Lighting, blur, noise.
    img = img * rng.uniform(0.55, 1.25) + rng.uniform(-30, 30)
    img = np.clip(img, 0, 255).astype(np.uint8)
    if rng.random() < 0.6:
        k = rng.choice([3, 5, 7])
        img = cv2.GaussianBlur(img, (k, k), 0)
    if rng.random() < 0.3:  # motion blur
        k = rng.choice([5, 9, 13])
        kern = np.zeros((k, k), np.float32)
        kern[k // 2, :] = 1.0 / k
        img = cv2.filter2D(img, -1, kern)
    img = np.clip(img.astype(np.float32) + np.random.normal(0, rng.uniform(0, 8), img.shape), 0, 255).astype(np.uint8)
    ok, enc = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, rng.randint(45, 95)])
    img = cv2.imdecode(enc, cv2.IMREAD_COLOR)
    return img, all_boxes, kind, values


def to_yolo(boxes, size):
    lines = []
    for cls, x0, y0, x1, y1 in boxes:
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(size, x1), min(size, y1)
        if x1 - x0 < 2 or y1 - y0 < 2:
            continue
        lines.append(f"{cls} {(x0 + x1) / 2 / size:.6f} {(y0 + y1) / 2 / size:.6f} {(x1 - x0) / size:.6f} {(y1 - y0) / size:.6f}")
    return lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/synth")
    ap.add_argument("--count", type=int, default=5000)
    ap.add_argument("--size", type=int, default=640)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--val", type=float, default=0.1, help="fraction for validation")
    args = ap.parse_args()
    rng = random.Random(args.seed)
    np.random.seed(args.seed)
    out = Path(args.out)
    for split in ("train", "val"):
        (out / "images" / split).mkdir(parents=True, exist_ok=True)
        (out / "labels" / split).mkdir(parents=True, exist_ok=True)
    rows = ["file,kind,sys,dia,pulse,sugar"]
    for i in range(args.count):
        split = "val" if i < args.count * args.val else "train"
        img, boxes, kind, v = compose(rng, args.size)
        name = f"synth_{i:06d}"
        cv2.imwrite(str(out / "images" / split / f"{name}.jpg"), img)
        (out / "labels" / split / f"{name}.txt").write_text("\n".join(to_yolo(boxes, args.size)) + "\n")
        rows.append(f"{name}.jpg,{kind},{v.get('sys', '')},{v.get('dia', '')},{v.get('pulse', '')},{v.get('sugar', '')}")
    (out / "readings.csv").write_text("\n".join(rows) + "\n")
    print(f"wrote {args.count} images to {out}")


if __name__ == "__main__":
    main()
