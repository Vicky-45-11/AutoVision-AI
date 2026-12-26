"""Export trained models to ONNX for in-browser inference and verify them.

Each ONNX graph has one input ("image:0", NHWC float32, already preprocessed)
and two outputs: the Grad-CAM convolutional feature map and the softmax
probabilities, so the browser can compute class activation maps itself.
The exported graph is scored on the whole test split with onnxruntime and the
result is written to ml/artifacts/<model>/onnx.json.

Usage: python -m ml.training.export_onnx --models custom_cnn,mobilenet_v3,efficientnet_b0 [--out DIR]
Needs: pip install tf2onnx onnx onnxruntime (see ml/requirements-export.txt)
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np

from ml.common import ARTIFACTS, load_config, preprocess_batch, read_json, resolve, write_json
from ml.training.data import load_split


def export(mid: str, out_dir: Path) -> dict:
    import keras
    import onnxruntime as ort
    import tensorflow as tf
    import tf2onnx
    from tensorflow.python.framework.convert_to_constants import convert_variables_to_constants_v2

    d = ARTIFACTS / mid
    info = read_json(d / "model_info.json")
    model = keras.models.load_model(d / "model.keras", compile=False)
    two = keras.Model(model.inputs, [model.get_layer(info["gradcam_layer"]).output, model.output])
    size = info["image_size"]
    spec = [tf.TensorSpec((1, size, size, 3), tf.float32, name="image")]

    @tf.function(input_signature=spec)
    def f(x):
        conv, probs = two(x, training=False)
        return {"conv": conv, "probs": probs}

    frozen = convert_variables_to_constants_v2(f.get_concrete_function())
    path = out_dir / f"{mid}.onnx"
    tf2onnx.convert.from_graph_def(frozen.graph.as_graph_def(), input_names=[t.name for t in frozen.inputs],
                                   output_names=[t.name for t in frozen.outputs], opset=17, output_path=str(path))

    cfg = load_config()
    classes = [c["id"] for c in read_json(d / "class_mapping.json")["classes"]]
    x, y = load_split(resolve(cfg["dataset"]["processed_dir"]), "test", classes, size)
    xp = preprocess_batch(x, info["preprocessing"])
    sess = ort.InferenceSession(str(path))
    names = [o.name for o in sess.get_outputs()]
    pi = next(i for i, o in enumerate(sess.get_outputs()) if o.shape[-1] == len(classes) and len(o.shape) == 2)
    probs = np.concatenate([sess.run(None, {sess.get_inputs()[0].name: xp[i:i + 1]})[pi] for i in range(len(xp))])
    keras_probs = model.predict(xp, batch_size=64, verbose=0)
    pred = probs.argmax(1)
    report = {
        "model_id": mid, "file": path.name, "bytes": path.stat().st_size, "outputs": names, "probs_output": names[pi],
        "test_images": int(len(y)), "onnx_test_accuracy": round(float((pred == y).mean()), 4),
        "keras_test_accuracy": round(float((keras_probs.argmax(1) == y).mean()), 4),
        "top1_agreement_with_keras": round(float((pred == keras_probs.argmax(1)).mean()), 4),
        "max_abs_prob_diff": float(np.abs(probs - keras_probs).max()),
    }
    write_json(d / "onnx.json", report)
    return report


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--models", default="custom_cnn,mobilenet_v3,efficientnet_b0")
    ap.add_argument("--out", default=str(ARTIFACTS / "onnx"))
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    for mid in args.models.split(","):
        print(export(mid, out), flush=True)


if __name__ == "__main__":
    main()
