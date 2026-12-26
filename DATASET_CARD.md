# Dataset card: 50 Types of Car Parts (as processed by AutoVision AI)

## Source

| | |
| --- | --- |
| Name | 50 Types of Car Parts – Image Classification |
| Author | Gerry (`gpiosenka`) |
| Host | Kaggle: <https://www.kaggle.com/datasets/gpiosenka/car-parts-40-classes> |
| Licence | **Apache 2.0**, as listed on the Kaggle dataset page (checked 2026-12-25) |
| Version used | Last updated 2024-02-24 per Kaggle metadata |
| Download | `ml/datasets/download_dataset.sh` (explicit, prints the source; the author's bundled pretrained `.h5` files are discarded unread) |

The images themselves appear to be collected from the web (product listings and photos); some carry retailer watermarks. The Kaggle licence covers the compiled dataset. If you redistribute images, keep this attribution and check that your use is compatible with the licence.

## Contents

- 9,239 RGB JPEG images, all 224×224, in 50 classes.
- Original split: 8,739 train / 250 valid / 250 test (5 per class in valid and test).
- Classes: A/C compressor (listed as *Air Compressor*), alternator, battery, brake caliper, brake pad, brake rotor, camshaft, carburetor (spelled *Carberator* in the source), clutch plate, coil spring, crankshaft, cylinder head, distributor, engine block, engine valve, fuel injector, fuse box, fuel cap (*Gas Cap*), headlights, idler arm, ignition coil, instrument cluster, leaf spring, lower control arm, muffler, oil filter, oil pan, oil pressure sensor, overflow tank, oxygen sensor, piston, pressure plate, radiator, radiator fan, radiator hose, radio, rim, shift knob, side mirror, spark plug, spoiler, starter, taillights, thermostat, torque converter, transmission, vacuum brake booster, valve lifter, water pump, window regulator.

The class list used by the models is generated from the folders and stored in each model's `class_mapping.json`. Components requested in the original brief that this dataset does **not** contain (for example tyre, bumper, door, bonnet, windshield, turbocharger, timing belt, differential, driveshaft, exhaust system as a whole, shock absorber, steering wheel) are not supported and are not claimed anywhere in the app.

## Processing (`ml/datasets/prepare_dataset.py`)

1. All three original splits are merged; the original 5-per-class test set is too small for per-class metrics.
2. Every file is decoded and verified (0 rejected).
3. Exact duplicates via SHA-256 (0 found) and near duplicates via 64-bit perceptual hash, Hamming distance ≤ 4 (65 pairs found).
4. Duplicate groups are merged with union-find and only one image per group is kept, so no near-duplicate can sit in both train and test.
5. 2 groups whose members had *different* labels (a brake rotor/pressure plate pair and a leaf spring/camshaft pair) were dropped as ambiguous.
6. Group-aware stratified split per class, seed 42: **7,337 train / 919 validation / 919 test**.

`ml/datasets/processed/dataset_report.json` records all of the above, including the exact cross-class pairs; `manifest.json` maps every processed file back to its source path.

## Class balance

Training images per class range from 95 to 168. Class weights (`sklearn` "balanced") are applied during training. See `docs/images/class_distribution.png`.

## Known limitations and biases

- **Studio-style photos.** Most images are catalogue shots on white or plain backgrounds, often new parts. Performance on greasy, installed, partially occluded or poorly lit parts in a real engine bay is expected to be lower and has not been measured.
- **Watermarks and text.** Some images include retailer logos or brand marks (for example a manufacturer name on a caliper). Models may partly rely on such cues; Grad-CAM helps reveal this.
- **One object per image.** The dataset is single-label; images containing several parts have no correct single answer.
- **Closed set.** Anything outside the 50 classes will still receive one of the 50 labels. The app's uncertainty gate catches some, not all, of these cases.
- **Label noise.** Web-collected data contains some mislabelled or ambiguous images; a small number were removed by the cross-class duplicate check, others likely remain.
