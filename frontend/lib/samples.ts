// Held-out test-split images from the training dataset (Apache 2.0). class_id is the ground-truth label.
export const SAMPLES = [
  {
    "file": "/samples/alternator.jpg",
    "class_id": "alternator",
    "label": "Alternator"
  },
  {
    "file": "/samples/brake_caliper.jpg",
    "class_id": "brake_caliper",
    "label": "Brake Caliper"
  },
  {
    "file": "/samples/spark_plug.jpg",
    "class_id": "spark_plug",
    "label": "Spark Plug"
  },
  {
    "file": "/samples/radiator.jpg",
    "class_id": "radiator",
    "label": "Radiator"
  },
  {
    "file": "/samples/headlights.jpg",
    "class_id": "headlights",
    "label": "Headlight"
  },
  {
    "file": "/samples/piston.jpg",
    "class_id": "piston",
    "label": "Piston"
  },
  {
    "file": "/samples/oil_filter.jpg",
    "class_id": "oil_filter",
    "label": "Oil Filter"
  },
  {
    "file": "/samples/starter.jpg",
    "class_id": "starter",
    "label": "Starter Motor"
  },
  {
    "file": "/samples/water_pump.jpg",
    "class_id": "water_pump",
    "label": "Water Pump"
  },
  {
    "file": "/samples/rim.jpg",
    "class_id": "rim",
    "label": "Wheel Rim"
  },
  {
    "file": "/samples/side_mirror.jpg",
    "class_id": "side_mirror",
    "label": "Side Mirror"
  },
  {
    "file": "/samples/fuel_injector.jpg",
    "class_id": "fuel_injector",
    "label": "Fuel Injector"
  },
  {
    "file": "/samples/coil_spring.jpg",
    "class_id": "coil_spring",
    "label": "Coil Spring"
  }
] as const;
export type Sample = (typeof SAMPLES)[number];
