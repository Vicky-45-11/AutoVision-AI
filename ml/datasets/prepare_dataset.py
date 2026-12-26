"""Validate, de-duplicate and split the car parts dataset.

Steps:
  1. Gather every image from the source train/valid/test folders.
  2. Validate each file (decodes, RGB-convertible, minimum size).
  3. Compute exact (SHA-256) and perceptual (pHash) hashes.
  4. Group exact and near-duplicates with union-find so that a group never
     spans two splits (prevents train/test leakage).
  5. Group-aware stratified split into train/val/test.
  6. Copy into processed/<split>/<class_slug>/ and write reports.

Usage:  python -m ml.datasets.prepare_dataset
"""
from __future__ import annotations

import hashlib
import shutil
from collections import Counter, defaultdict
from pathlib import Path

import imagehash
import numpy as np
from PIL import Image

from ml.common import load_config, pretty_label, resolve, set_seed, slugify, write_json

IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp"}


class UnionFind:
    def __init__(self, n: int):
        self.p = list(range(n))

    def find(self, a: int) -> int:
        while self.p[a] != a:
            self.p[a] = self.p[self.p[a]]
            a = self.p[a]
        return a

    def union(self, a: int, b: int) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.p[rb] = ra


def gather(raw_dir: Path) -> list[tuple[Path, str]]:
    items = []
    for split_dir in sorted(p for p in raw_dir.iterdir() if p.is_dir()):
        for cls_dir in sorted(p for p in split_dir.iterdir() if p.is_dir()):
            for f in sorted(cls_dir.iterdir()):
                if f.suffix.lower() in IMAGE_EXT:
                    items.append((f, cls_dir.name))
    return items


def main() -> None:
    cfg = load_config()
    dcfg = cfg["dataset"]
    set_seed(cfg["seed"])
    raw_dir = resolve(dcfg["raw_dir"])
    out_dir = resolve(dcfg["processed_dir"])
    if not raw_dir.exists():
        raise SystemExit(f"raw dataset not found at {raw_dir}; see DATASET_CARD.md")

    items = gather(raw_dir)
    print(f"found {len(items)} files")

    valid, rejected = [], []
    sha, phash = [], []
    for path, cls in items:
        try:
            with Image.open(path) as im:
                im.verify()
            with Image.open(path) as im:
                im = im.convert("RGB")
                if min(im.size) < dcfg["min_image_side"]:
                    raise ValueError(f"too small {im.size}")
                phash.append(imagehash.phash(im))
            sha.append(hashlib.sha256(path.read_bytes()).hexdigest())
            valid.append((path, cls))
        except Exception as exc:  # noqa: BLE001 - report and skip any bad file
            rejected.append({"file": str(path.relative_to(raw_dir)), "reason": str(exc)})
    print(f"valid {len(valid)}, rejected {len(rejected)}")

    n = len(valid)
    uf = UnionFind(n)
    by_sha: dict[str, int] = {}
    exact_dupes = 0
    for i, h in enumerate(sha):
        if h in by_sha:
            uf.union(by_sha[h], i)
            exact_dupes += 1
        else:
            by_sha[h] = i

    # Near-duplicates: compare 64-bit pHashes with vectorised Hamming distance.
    bits = np.array([h.hash.flatten() for h in phash], dtype=np.uint8)  # n x 64
    packed = np.packbits(bits, axis=1)  # n x 8
    near_pairs = 0
    cross_class_pairs = []
    thr = dcfg["phash_max_distance"]
    for i in range(n):
        x = np.bitwise_xor(packed[i + 1 :], packed[i])
        d = np.unpackbits(x, axis=1).sum(axis=1)
        for j in np.nonzero(d <= thr)[0]:
            j = int(j) + i + 1
            uf.union(i, j)
            near_pairs += 1
            if valid[i][1] != valid[j][1]:
                cross_class_pairs.append(
                    [str(valid[i][0].relative_to(raw_dir)), str(valid[j][0].relative_to(raw_dir))]
                )

    groups: dict[int, list[int]] = defaultdict(list)
    for i in range(n):
        groups[uf.find(i)].append(i)

    # Drop groups whose members disagree on the label (ambiguous), keep one
    # representative per remaining group plus its duplicates in the same split.
    ambiguous = [g for g in groups.values() if len({valid[i][1] for i in g}) > 1]
    ambiguous_ids = {i for g in ambiguous for i in g}

    rng = np.random.default_rng(cfg["seed"])
    split_of: dict[int, str] = {}
    per_class_groups: dict[str, list[list[int]]] = defaultdict(list)
    for root, members in groups.items():
        if members[0] in ambiguous_ids:
            continue
        # Keep only one copy of each duplicate group: extra copies add no
        # information and would bias the class weights.
        per_class_groups[valid[members[0]][1]].append(members[:1])

    fr = dcfg["split"]
    for cls, glist in per_class_groups.items():
        order = rng.permutation(len(glist))
        n_g = len(glist)
        n_test = max(1, round(n_g * fr["test"]))
        n_val = max(1, round(n_g * fr["val"]))
        for rank, gi in enumerate(order):
            split = "test" if rank < n_test else "val" if rank < n_test + n_val else "train"
            for i in glist[gi]:
                split_of[i] = split

    if out_dir.exists():
        shutil.rmtree(out_dir)
    counts: dict[str, Counter] = {s: Counter() for s in ("train", "val", "test")}
    manifest = []
    for i, split in sorted(split_of.items()):
        path, cls = valid[i]
        slug = slugify(cls)
        dst = out_dir / split / slug / f"{slug}_{i:05d}{path.suffix.lower()}"
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, dst)
        counts[split][slug] += 1
        manifest.append({"file": str(dst.relative_to(out_dir)), "source": str(path.relative_to(raw_dir)), "label": slug, "split": split})

    classes = sorted({slugify(c) for _, c in valid})
    labels = {slugify(c): pretty_label(c) for _, c in valid}
    report = {
        "source": "Kaggle: gpiosenka/car-parts-40-classes ('50 Types of Car Parts')",
        "license": "Apache 2.0 (as listed on Kaggle)",
        "files_found": len(items),
        "files_valid": len(valid),
        "files_rejected": rejected,
        "exact_duplicates": exact_dupes,
        "near_duplicate_pairs": near_pairs,
        "phash_max_distance": thr,
        "cross_class_near_duplicate_pairs": cross_class_pairs,
        "ambiguous_groups_dropped": len(ambiguous),
        "images_after_dedup": len(split_of),
        "num_classes": len(classes),
        "classes": [{"id": c, "label": labels[c]} for c in classes],
        "split_counts": {s: dict(sorted(c.items())) for s, c in counts.items()},
        "split_totals": {s: sum(c.values()) for s, c in counts.items()},
    }
    write_json(out_dir / "dataset_report.json", report)
    write_json(out_dir / "manifest.json", manifest)
    print({k: report[k] for k in ("files_valid", "exact_duplicates", "near_duplicate_pairs", "ambiguous_groups_dropped", "images_after_dedup", "split_totals")})


if __name__ == "__main__":
    main()
