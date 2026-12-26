# AutoVision AI · in-browser edition

A static page in which three of the trained models run in the visitor's browser with
[ONNX Runtime Web](https://onnxruntime.ai/) (WebAssembly, single thread). Photos never leave the device.

Sections: Studio (upload, paste or sample → top-5 + class activation map), Robustness Lab (ten corruptions,
re-implemented in JavaScript), Human vs AI (100 held-out test photos), Models (measured metrics), and the 50-part catalogue.

## Build

```bash
pip install -r ml/requirements-export.txt
python -m ml.training.export_onnx            # writes ml/artifacts/onnx/*.onnx and verifies each on the test split
(cd /tmp && npm pack onnxruntime-web@1.31.1 && tar xzf onnxruntime-web-1.31.1.tgz)
python web-demo/build.py --ort-dist /tmp/package/dist
python -m http.server -d web-demo/dist 8080  # any static server works
```

`build.py` only copies measured artefacts (metrics, ONNX checks, robustness benchmark, class list) into `dist/data.json`.
Models are shipped as base64 text because some static hosts refuse unknown binary types; the page decodes them before
creating the ONNX session.

## Why the heat map is exact

Each network ends with convolution → global average pooling → dense softmax. For such a head the Grad-CAM weights are
`W[k, c] / (h·w)`, so Grad-CAM equals `ReLU(Σ_k W[k, c] · A_k)` (class activation mapping). The ONNX graph returns the
last feature map `A`, the page multiplies it by the dense weights in `models/<id>.dense.txt`. Checked against the
server's gradient-based Grad-CAM: maximum difference below 3·10⁻⁷ for all three models.

## Sections

Studio (with Second opinion and Occlusion test), Live camera, Batch (with the 100-photo on-device benchmark), Robustness Lab, Human vs AI, Models (with per-class F1 and browser consensus) and the 50-part catalogue. The page declares the `camera` and `downloads` artifact capabilities so the camera and CSV export work inside the claude.ai viewer.
