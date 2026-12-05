"""Checks the post-processing on true boxes from the synthetic set (should be ~100%).

    python ml/check_post.py data/synth
"""
import csv
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from sevenseg_post import read_display, yolo_to_dets  # noqa: E402


def main(root: str) -> None:
    root_p = Path(root)
    ok = tot = 0
    for r in csv.DictReader(open(root_p / "readings.csv")):
        lab = next(root_p.glob(f"labels/*/{r['file'][:-4]}.txt"))
        res = read_display(yolo_to_dets(lab.read_text().splitlines()), r["kind"])
        if r["kind"] == "bp":
            good = res.get("kind") == "bp" and (res["sys"], res["dia"], res["pulse"]) == (int(r["sys"]), int(r["dia"]), int(r["pulse"]))
        else:
            good = res.get("kind") == "sugar" and res["value"] == int(r["sugar"])
        ok += good
        tot += 1
    print(f"post-processing on true boxes: {ok}/{tot} = {100 * ok / max(1, tot):.1f}%")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "data/synth")
