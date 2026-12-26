"""Model builders. Every model is a single flat functional graph so that
Grad-CAM can read any convolutional layer directly."""
from __future__ import annotations

import tensorflow as tf

L = tf.keras.layers


def custom_cnn(num_classes: int, size: int, dropout: float = 0.4) -> tf.keras.Model:
    """Plain VGG-style baseline sized for CPU training (~0.2 GMAC per image).

    Strided stem, then conv/BN/ReLU blocks with max-pooling, doubling width.
    """
    def cbr(x, filters, name, strides=1):
        x = L.Conv2D(filters, 3, strides=strides, padding="same", use_bias=False, name=f"{name}_conv")(x)
        x = L.BatchNormalization(name=f"{name}_bn")(x)
        return L.ReLU(name=f"{name}_relu")(x)

    inp = tf.keras.Input((size, size, 3), name="image")
    x = cbr(inp, 24, "stem", strides=2)
    x = cbr(x, 32, "block1a")
    x = L.MaxPooling2D(name="block1_pool")(x)
    for i, filters in enumerate([64, 128], start=2):
        x = cbr(x, filters, f"block{i}a")
        x = cbr(x, filters, f"block{i}b")
        x = L.MaxPooling2D(name=f"block{i}_pool")(x)
    x = cbr(x, 256, "block4a")
    x = cbr(x, 256, "last")
    x = L.GlobalAveragePooling2D(name="gap")(x)
    x = L.Dropout(dropout, name="head_dropout")(x)
    out = L.Dense(num_classes, activation="softmax", name="predictions")(x)
    return tf.keras.Model(inp, out, name="custom_cnn")


def _backbone(model_id: str, inp):
    apps = tf.keras.applications
    if model_id == "mobilenet_v3":
        return apps.MobileNetV3Large(include_top=False, weights="imagenet", input_tensor=inp, include_preprocessing=True)
    if model_id == "efficientnet_b0":
        return apps.EfficientNetB0(include_top=False, weights="imagenet", input_tensor=inp)
    if model_id == "resnet50":
        return apps.ResNet50(include_top=False, weights="imagenet", input_tensor=inp)
    raise ValueError(model_id)


def transfer_model(model_id: str, num_classes: int, size: int, dropout: float) -> tf.keras.Model:
    inp = tf.keras.Input((size, size, 3), name="image")
    base = _backbone(model_id, inp)
    x = L.GlobalAveragePooling2D(name="gap")(base.output)
    x = L.Dropout(dropout, name="head_dropout")(x)
    out = L.Dense(num_classes, activation="softmax", name="predictions")(x)
    return tf.keras.Model(inp, out, name=model_id)


def last_conv_layer(model: tf.keras.Model) -> str:
    """Name of the last layer with a 4D (spatial) output before global pooling."""
    gap_idx = [i for i, l in enumerate(model.layers) if l.name == "gap"][0]
    for layer in reversed(model.layers[:gap_idx]):
        shape = layer.output.shape
        if len(shape) == 4:
            return layer.name
    raise RuntimeError("no spatial layer found")
