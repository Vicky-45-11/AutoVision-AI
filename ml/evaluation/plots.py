"""Figures for the README from real artefacts: class distribution and training curves.

Usage: python -m ml.evaluation.plots
"""
from __future__ import annotations

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

from ml.common import ARTIFACTS, ROOT, read_json, resolve, load_config  # noqa: E402

plt.rcParams.update({"figure.facecolor": "#0a0b0c", "axes.facecolor": "#0a0b0c", "axes.edgecolor": "#353b42",
                     "axes.labelcolor": "#cfd5db", "xtick.color": "#858e98", "ytick.color": "#858e98", "text.color": "#e8ebee",
                     "font.size": 9, "axes.grid": True, "grid.color": "#1b1f23"})
COLORS = {"custom_cnn": "#aab2bb", "mobilenet_v3": "#4fd8e8", "efficientnet_b0": "#ff8a3d", "resnet50": "#6fdc8c"}


def main() -> None:
    out = ROOT / "docs" / "images"
    out.mkdir(parents=True, exist_ok=True)
    rep = read_json(resolve(load_config()["dataset"]["processed_dir"]) / "dataset_report.json")
    labels = {c["id"]: c["label"] for c in rep["classes"]}
    train = rep["split_counts"]["train"]
    items = sorted(train.items(), key=lambda kv: kv[1])
    fig, ax = plt.subplots(figsize=(10, 9))
    ax.barh([labels[k] for k, _ in items], [v for _, v in items], color="#4fd8e8")
    ax.set_xlabel("training images")
    ax.set_title("Training images per class (after de-duplication)")
    fig.tight_layout()
    fig.savefig(out / "class_distribution.png", dpi=110)
    plt.close(fig)

    fig, axes = plt.subplots(1, 2, figsize=(11, 3.8))
    for d in sorted(p for p in ARTIFACTS.iterdir() if (p / "history.json").exists()):
        h = read_json(d / "history.json")
        e = [r["epoch"] for r in h]
        axes[0].plot(e, [r["val_loss"] for r in h], color=COLORS.get(d.name), label=d.name)
        axes[1].plot(e, [r["val_accuracy"] for r in h], color=COLORS.get(d.name), label=d.name)
    axes[0].set_title("Validation loss")
    axes[1].set_title("Validation accuracy")
    for a in axes:
        a.set_xlabel("epoch")
        a.legend(frameon=False)
    fig.tight_layout()
    fig.savefig(out / "validation_curves.png", dpi=110)
    print("wrote figures to", out)


if __name__ == "__main__":
    main()
