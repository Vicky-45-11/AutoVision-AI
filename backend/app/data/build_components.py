"""Source of the curated component knowledge base.

Run `python backend/app/data/build_components.py` to regenerate components.json.
Entries are general, widely documented automotive facts written for
orientation, not repair instructions. Always follow the vehicle maker's
service manual for specifics.
"""
import json
from pathlib import Path

SYSTEMS = {
    "engine": "Engine system",
    "electrical": "Electrical system",
    "transmission": "Transmission system",
    "braking": "Braking system",
    "suspension": "Suspension & steering",
    "cooling": "Cooling & climate",
    "fuel_exhaust": "Fuel & exhaust",
    "exterior": "Exterior components",
    "interior": "Interior & controls",
}

C = {}


def add(id, name, system, description, function, location, related, maintenance, symptoms):
    C[id] = dict(id=id, name=name, system=system, system_label=SYSTEMS[system], description=description,
                 function=function, location=location, related=related, maintenance=maintenance, symptoms=symptoms)


add("air_compressor", "A/C Compressor", "cooling",
    "Belt- or electrically-driven pump at the heart of the air-conditioning circuit. Most belt-driven units engage through an electromagnetic clutch on the front pulley.",
    "Compresses low-pressure refrigerant vapour into high-pressure, hot vapour so it can reject heat in the condenser and later cool the cabin through the evaporator.",
    "Front of the engine, driven by the accessory (serpentine) belt; electric units in hybrids and EVs sit near the power electronics.",
    ["radiator_fan", "radiator", "alternator"],
    "Run the A/C briefly every few weeks to keep seals lubricated. Refrigerant work requires certified equipment because refrigerants must not be vented.",
    ["Warm air from vents with A/C on", "Clutch not engaging or cycling rapidly", "Grinding or squealing when A/C is switched on", "Refrigerant or oil residue around the unit"])

add("alternator", "Alternator", "electrical",
    "Belt-driven AC generator with an internal rectifier and voltage regulator.",
    "Generates electrical power while the engine runs, supplying the vehicle's loads and recharging the 12 V battery (typically regulated to roughly 13.5-14.7 V).",
    "Front of the engine, driven by the accessory belt.",
    ["battery", "starter", "fuse_box"],
    "Check belt tension and condition at service intervals; keep connections clean and tight. Output can be checked with a voltmeter at the battery with the engine running.",
    ["Battery warning light on the dash", "Dim or flickering lights", "Repeatedly flat battery", "Whining or grinding from the front of the engine", "Burning smell from an overloaded belt or wiring"])

add("battery", "Battery", "electrical",
    "Rechargeable 12 V battery, usually lead-acid (flooded, EFB or AGM). EVs and hybrids also carry a separate high-voltage traction battery.",
    "Supplies the high current needed to crank the starter and powers electrical systems when the engine is off; buffers voltage spikes.",
    "Engine bay in most cars; some models place it in the boot or under a seat.",
    ["alternator", "starter", "fuse_box"],
    "Keep terminals clean and tight, check charge state before winter, and replace with the correct type (AGM where specified, especially on start-stop cars). Typical life is several years depending on climate and use.",
    ["Slow cranking", "Clicking but no start", "Battery warning light", "Swollen case or corroded terminals", "Electrical resets after starting"])

add("brake_caliper", "Brake Caliper", "braking",
    "Hydraulic clamp that straddles the brake rotor. Floating calipers use one-side pistons on sliding pins; fixed calipers have opposed pistons.",
    "Converts hydraulic brake pressure into clamping force, pressing the brake pads against the rotor to slow the wheel.",
    "At each disc-braked wheel, mounted to the steering knuckle or axle bracket over the rotor.",
    ["brake_pad", "brake_rotor", "vacuum_brake_booster"],
    "Inspect at every pad change: slide pins should move freely and be lubricated, dust boots intact. Brake fluid is hygroscopic and should be replaced at the maker's interval.",
    ["Car pulls to one side when braking", "One wheel much hotter or dustier than others", "Uneven pad wear", "Brake fluid leak at the wheel", "Dragging brake or burning smell"])

add("brake_pad", "Brake Pad", "braking",
    "Steel backing plate with a bonded friction compound (organic, semi-metallic or ceramic). Many pads carry a wear indicator.",
    "Provides the friction surface that the caliper presses against the rotor, turning motion into heat.",
    "Inside the brake caliper at each disc-braked wheel.",
    ["brake_caliper", "brake_rotor"],
    "Check thickness at regular services and replace in axle pairs. New pads need bedding-in per the manufacturer's procedure.",
    ["Squealing from the wear indicator", "Grinding (metal on metal)", "Longer stopping distances", "Brake pad warning light", "Vibration under braking"])

add("brake_rotor", "Brake Rotor (Disc)", "braking",
    "Cast-iron (sometimes composite) disc that rotates with the wheel; may be solid or ventilated with internal vanes.",
    "Gives the pads a rotating surface to grip and absorbs and sheds the heat generated during braking.",
    "Bolted between the wheel hub and the wheel, inside the caliper.",
    ["brake_pad", "brake_caliper", "rim"],
    "Measure thickness against the minimum stamped on the disc; check for scoring, lips and run-out. Replace or machine in axle pairs.",
    ["Steering wheel or pedal vibration when braking", "Deep grooves or a raised lip", "Blue heat discolouration", "Noise under braking"])

add("camshaft", "Camshaft", "engine",
    "Rotating shaft with eccentric lobes, driven from the crankshaft by a timing belt, chain or gears at half crank speed in four-stroke engines.",
    "Opens and closes the intake and exhaust valves at the right moment and for the right duration via lifters, rockers or followers.",
    "In the cylinder head (overhead cam) or in the engine block (pushrod engines).",
    ["valve_lifter", "engine_valve", "cylinder_head", "crankshaft"],
    "Clean oil at the correct grade protects lobes and bearings. Timing belts/chains must be serviced at the specified interval; failure can damage valves on interference engines.",
    ["Check-engine light with cam position or timing codes", "Ticking or tapping from the top of the engine", "Rough running or misfires", "Power loss"])

add("carburetor", "Carburetor", "fuel_exhaust",
    "Mechanical fuel-metering device using a venturi and jets; largely replaced by fuel injection in road cars from the late 1980s-1990s, still found in classics and small engines. (Spelled 'carberator' in the source dataset.)",
    "Mixes fuel with incoming air in a ratio suitable for combustion, varying it with throttle opening and engine demand.",
    "On top of or beside the intake manifold, under the air filter housing.",
    ["fuel_injector", "engine_block"],
    "Periodic cleaning and adjustment of idle mixture and speed; fuel left standing can varnish jets.",
    ["Hard starting", "Rough or hunting idle", "Black smoke (rich) or backfiring (lean)", "Fuel smell or flooding", "Hesitation on acceleration"])

add("clutch_plate", "Clutch Plate (Friction Disc)", "transmission",
    "Splined disc faced with friction material and usually fitted with torsional damper springs.",
    "Transmits engine torque from the flywheel to the gearbox input shaft when clamped, and lets the driver disconnect the drive to change gear or stop.",
    "Between the engine flywheel and the pressure plate, inside the bell housing of manual transmissions.",
    ["pressure_plate", "transmission", "crankshaft"],
    "Wear depends heavily on driving style; avoid riding the clutch. Usually replaced as a kit with the pressure plate and release bearing.",
    ["Clutch slip (revs rise without acceleration)", "Judder when pulling away", "Burning smell", "High biting point", "Difficulty engaging gears"])

add("coil_spring", "Coil Spring", "suspension",
    "Helical steel spring, often mounted around a shock absorber (coilover/strut) or seated separately on the axle or control arm.",
    "Supports the vehicle's weight, sets ride height and absorbs road impacts.",
    "At each corner of the suspension, between the body/subframe and the axle or control arm.",
    ["lower_control_arm", "leaf_spring"],
    "Inspect for cracks, corrosion and broken coils, especially at the ends. Replace in axle pairs; compression requires proper spring compressors.",
    ["Car sits lower at one corner", "Clunk over bumps", "Uneven tyre wear", "Visible broken coil"])

add("crankshaft", "Crankshaft", "engine",
    "Forged or cast shaft with offset crankpins and counterweights, supported in main bearings in the engine block.",
    "Converts the pistons' reciprocating motion into rotation and drives the flywheel, timing system and accessories.",
    "Bottom of the engine block, above the oil pan.",
    ["piston", "engine_block", "camshaft", "oil_pan"],
    "Protected by oil pressure and clean oil; bearing wear is usually the result of oil starvation or contamination.",
    ["Deep knocking from the bottom end", "Low oil pressure warning", "Vibration", "Crank position sensor fault codes"])

add("cylinder_head", "Cylinder Head", "engine",
    "Casting (aluminium or iron) bolted on top of the block with a head gasket; contains combustion chambers, ports, valves and often the camshafts.",
    "Seals the top of the cylinders and houses the valvetrain that controls flow into and out of each cylinder.",
    "Top of the engine block.",
    ["engine_block", "engine_valve", "camshaft", "spark_plug"],
    "Avoid overheating, which can warp the head and fail the gasket. Follow torque sequences exactly when refitting.",
    ["White exhaust smoke and coolant loss", "Overheating", "Oil and coolant mixing", "Compression loss in one or more cylinders"])

add("distributor", "Distributor", "electrical",
    "Rotating switch driven from the camshaft with a rotor, cap and (in older systems) breaker points or a pickup. Replaced by distributorless and coil-on-plug ignition in modern engines.",
    "Routes high-voltage pulses from the ignition coil to each spark plug in firing order and, in older designs, sets ignition timing.",
    "On the engine, usually at the end or side of the cylinder head or block.",
    ["ignition_coil", "spark_plug", "camshaft"],
    "Inspect cap and rotor for cracks and carbon tracking; set timing to specification on older engines.",
    ["Misfires", "Hard starting in damp weather", "Rough idle", "Engine cuts out"])

add("engine_block", "Engine Block", "engine",
    "Main structural casting of the engine (cast iron or aluminium) containing the cylinders, coolant passages and oil galleries.",
    "Houses pistons and crankshaft and provides mounting points for the cylinder head, oil pan and ancillaries.",
    "Centre of the engine assembly in the engine bay.",
    ["cylinder_head", "crankshaft", "piston", "oil_pan"],
    "Correct coolant mixture prevents corrosion and freezing damage; avoid overheating.",
    ["External coolant or oil leaks", "Coolant in oil", "Overheating", "Visible cracks"])

add("engine_valve", "Engine Valve (Poppet Valve)", "engine",
    "Mushroom-shaped valve with a head and stem, closed by a valve spring. Exhaust valves are built to withstand higher temperatures.",
    "Opens to let air-fuel mixture in (intake) or exhaust gases out (exhaust), and seals the combustion chamber when closed.",
    "In the cylinder head, operated by the camshaft.",
    ["cylinder_head", "camshaft", "valve_lifter"],
    "Valve clearance adjustment at specified intervals on engines without hydraulic lifters.",
    ["Loss of compression", "Ticking from excessive clearance", "Misfire", "Blue smoke from worn stem seals"])

add("fuel_injector", "Fuel Injector", "fuel_exhaust",
    "Electrically controlled valve (solenoid or piezo) that sprays atomised fuel; port injection sprays into the intake, direct injection into the cylinder.",
    "Meters precise amounts of fuel as commanded by the engine control unit.",
    "On the intake manifold/fuel rail (port injection) or in the cylinder head (direct injection).",
    ["carburetor", "spark_plug", "oxygen_sensor"],
    "Quality fuel and fuel filter changes keep injectors clean; deposits can be addressed with professional cleaning.",
    ["Misfire", "Rough idle", "Fuel smell", "Poor economy", "Hard starting"])

add("fuse_box", "Fuse Box", "electrical",
    "Panel holding fuses and relays that protect and switch the vehicle's electrical circuits. Many cars have one in the engine bay and one inside the cabin.",
    "Breaks a circuit when current exceeds a safe level to prevent wiring damage or fire, and distributes power to circuits.",
    "Engine bay and/or under the dashboard, in the footwell or at the side of the dash.",
    ["battery", "alternator"],
    "Replace a blown fuse only with the same rating; a fuse that blows repeatedly indicates a fault to diagnose.",
    ["A circuit stops working", "Repeated blown fuses", "Melted or corroded terminals"])

add("gas_cap", "Fuel Cap", "fuel_exhaust",
    "Sealing cap for the fuel filler neck, often with a ratchet or tether. Some cars use a capless filler.",
    "Seals the fuel tank against leaks and fuel vapour escape, which is part of the evaporative emissions (EVAP) system.",
    "Behind the fuel filler flap on the side or rear of the vehicle.",
    ["fuel_injector"],
    "Tighten until it clicks; replace if the seal is cracked.",
    ["Check-engine light with an EVAP leak code", "Fuel smell near the filler", "Cap does not click or seal"])

add("headlights", "Headlight", "exterior",
    "Front lamp assembly with halogen, HID (xenon) or LED light sources behind a lens or projector.",
    "Lights the road ahead (low and high beam) and makes the vehicle visible to others.",
    "Front corners of the vehicle.",
    ["taillights", "fuse_box", "battery"],
    "Keep lenses clean and clear; check aim after replacement or front-end repairs.",
    ["Dim or yellowed output", "Flickering", "Bulb out warning", "Condensation inside the lens"])

add("idler_arm", "Idler Arm", "suspension",
    "Pivoting arm in parallelogram steering linkages, mirroring the pitman arm on the opposite side.",
    "Supports the passenger-side end of the centre link so both front wheels steer together.",
    "Under the front of vehicles with recirculating-ball steering (common on older trucks and SUVs), bolted to the frame.",
    ["lower_control_arm"],
    "Check for play during steering and suspension inspections; lubricate if fitted with a grease nipple.",
    ["Loose or wandering steering", "Clunk when turning", "Uneven front tyre wear"])

add("ignition_coil", "Ignition Coil", "electrical",
    "Transformer that steps the 12 V supply up to tens of thousands of volts. Modern engines often use one coil per plug (coil-on-plug).",
    "Produces the high-voltage pulse that fires the spark plug.",
    "On top of each spark plug (coil-on-plug) or as a coil pack/single coil on the engine.",
    ["spark_plug", "distributor"],
    "Usually replaced only on failure; inspect boots when changing plugs.",
    ["Misfire codes for one cylinder", "Rough running under load", "Flashing check-engine light", "Hard starting"])

add("instrument_cluster", "Instrument Cluster", "interior",
    "Display panel with gauges, warning lights and, increasingly, a configurable digital screen.",
    "Shows speed, engine speed, fuel level, temperatures and warnings to the driver.",
    "Behind the steering wheel on the dashboard.",
    ["fuse_box", "radio"],
    "Generally maintenance-free; faults often trace back to sensors, wiring or software.",
    ["Gauges dead or erratic", "Backlight failure", "Warning lights that stay on or flicker"])

add("leaf_spring", "Leaf Spring", "suspension",
    "Stack of curved steel (or composite) leaves clamped together, attached to the chassis by shackles and to the axle by U-bolts.",
    "Supports the load and also locates the axle; common on trucks, vans and the rear of older vehicles.",
    "Rear axle of many pickups, vans and heavy-duty vehicles.",
    ["coil_spring"],
    "Inspect for cracked leaves, worn bushes and loose U-bolts.",
    ["Sagging at the rear", "Clunking over bumps", "Axle wind-up or wheel hop", "Visible broken leaf"])

add("lower_control_arm", "Lower Control Arm", "suspension",
    "Hinged link (A-arm or wishbone) with bushes at the body end and a ball joint at the wheel end.",
    "Locates the wheel hub, allowing vertical suspension travel while controlling its position and alignment.",
    "Lower part of the suspension at each front wheel (and many rear designs), between the subframe and the steering knuckle.",
    ["coil_spring", "idler_arm", "rim"],
    "Inspect bushes and ball joints for wear or play; wheel alignment is required after replacement.",
    ["Clunk over bumps", "Steering wander", "Uneven tyre wear", "Vibration under braking"])

add("muffler", "Muffler (Silencer)", "fuel_exhaust",
    "Chambered or perforated-tube canister in the exhaust system.",
    "Reduces exhaust noise by reflecting and absorbing pressure pulses.",
    "Under the vehicle near the rear, before the tailpipe.",
    ["oxygen_sensor"],
    "Check for corrosion and loose hangers; short trips accelerate internal rusting from condensation.",
    ["Louder exhaust", "Rattling under the car", "Exhaust smell in the cabin", "Visible holes or rust"])

add("oil_filter", "Oil Filter", "engine",
    "Spin-on canister or replaceable cartridge with pleated filter media and an anti-drainback valve.",
    "Removes particles and contaminants from engine oil before it reaches bearings and other moving parts.",
    "On the engine block, often low on the front or side; cartridge filters sit in a housing on the engine.",
    ["oil_pan", "oil_pressure_sensor", "engine_block"],
    "Replace at every oil change with the correct specification.",
    ["Oil leak at the filter seal", "Low oil pressure warning"])

add("oil_pan", "Oil Pan (Sump)", "engine",
    "Pressed-steel or cast-aluminium pan bolted to the bottom of the engine block, with a drain plug.",
    "Stores engine oil and lets it drain back from the engine; the oil pump draws from it.",
    "Bottom of the engine.",
    ["oil_filter", "crankshaft", "engine_block"],
    "Use a new drain-plug washer at oil changes and torque the plug correctly.",
    ["Oil spots under the car", "Low oil level", "Visible dent or damage"])

add("oil_pressure_sensor", "Oil Pressure Sensor / Switch", "engine",
    "Pressure switch or transducer screwed into an oil gallery.",
    "Reports engine oil pressure to the warning light or engine computer.",
    "On the engine block or near the oil filter housing.",
    ["oil_filter", "oil_pan", "instrument_cluster"],
    "Treat an oil-pressure warning as serious: stop the engine safely and check the oil level before driving further.",
    ["Oil pressure light flickering or staying on", "Oil leak at the sender", "Erratic gauge reading"])

add("overflow_tank", "Coolant Overflow / Expansion Tank", "cooling",
    "Plastic reservoir with level marks connected to the cooling system.",
    "Holds coolant as it expands when hot and returns it as the system cools; in pressurised designs it carries the pressure cap.",
    "Engine bay, near the radiator or on an inner fender.",
    ["radiator", "radiator_hose", "water_pump"],
    "Check level with the engine cold. Never open a hot pressurised cap.",
    ["Coolant level dropping", "Cracked or discoloured tank", "Overheating", "Sweet coolant smell"])

add("oxygen_sensor", "Oxygen (Lambda) Sensor", "fuel_exhaust",
    "Heated sensor (zirconia or wide-band) screwed into the exhaust.",
    "Measures oxygen in the exhaust so the engine computer can adjust the air-fuel ratio; a downstream sensor monitors the catalytic converter.",
    "In the exhaust manifold or downpipe, before and after the catalytic converter.",
    ["fuel_injector", "muffler"],
    "Typically replaced on failure or at high mileage; silicone and oil contamination shorten life.",
    ["Check-engine light", "Poor fuel economy", "Failed emissions test", "Rough idle"])

add("piston", "Piston", "engine",
    "Cylindrical aluminium component with rings, connected to the crankshaft by a connecting rod.",
    "Moves up and down in the cylinder, compressing the charge and transferring combustion force to the crankshaft.",
    "Inside each cylinder of the engine block.",
    ["crankshaft", "engine_block", "cylinder_head"],
    "Clean oil and correct warm-up limit ring and skirt wear.",
    ["Blue smoke and oil consumption (worn rings)", "Piston slap noise when cold", "Low compression"])

add("pressure_plate", "Clutch Pressure Plate", "transmission",
    "Spring-loaded (usually diaphragm-spring) assembly bolted to the flywheel.",
    "Clamps the clutch plate against the flywheel; the release bearing pushes the diaphragm to free it.",
    "Bell housing between the engine and a manual gearbox.",
    ["clutch_plate", "transmission"],
    "Replaced together with the clutch plate as a kit.",
    ["Clutch slip", "Heavy pedal", "Judder", "Difficulty disengaging"])

add("radiator", "Radiator", "cooling",
    "Heat exchanger of tubes and fins with end tanks.",
    "Transfers engine heat from the coolant to the air flowing through its core.",
    "Front of the vehicle, behind the grille.",
    ["radiator_fan", "radiator_hose", "water_pump", "thermostat", "overflow_tank"],
    "Keep the core clear of debris; replace coolant at the maker's interval.",
    ["Overheating", "Coolant leaks or puddles", "Sludge in the coolant", "Bent or blocked fins"])

add("radiator_fan", "Radiator Cooling Fan", "cooling",
    "Electric fan(s) in a shroud, or a belt-driven fan with viscous clutch on older or rear-wheel-drive layouts.",
    "Draws air through the radiator and A/C condenser when vehicle speed alone is not enough.",
    "Behind (or in front of) the radiator.",
    ["radiator", "air_compressor", "thermostat"],
    "Check that it runs when the engine is hot or the A/C is on.",
    ["Overheating in traffic", "Fan running constantly", "Loud fan noise", "Poor A/C performance at idle"])

add("radiator_hose", "Radiator Hose", "cooling",
    "Reinforced rubber hoses (upper and lower) with clamps.",
    "Carry coolant between the engine and the radiator.",
    "Between the engine (thermostat housing/water pump) and the radiator.",
    ["radiator", "thermostat", "water_pump"],
    "Squeeze-test for softness or cracking at services; replace if swollen.",
    ["Coolant leak", "Collapsed or swollen hose", "Overheating", "Cracks at the ends"])

add("radio", "Radio / Head Unit", "interior",
    "In-dash audio and infotainment unit, from simple radios to touchscreen systems.",
    "Provides audio, media, phone connectivity and often navigation and vehicle settings.",
    "Centre of the dashboard.",
    ["fuse_box", "instrument_cluster"],
    "Keep software up to date where the maker offers updates.",
    ["No power", "No sound", "Unresponsive screen", "Drains the battery when off"])

add("rim", "Wheel Rim", "exterior",
    "Steel or alloy wheel onto which the tyre is mounted.",
    "Carries the tyre, transfers loads from the hub to the tyre and helps dissipate brake heat.",
    "Each wheel position, bolted to the hub.",
    ["brake_rotor", "lower_control_arm"],
    "Torque wheel nuts to specification; inspect for cracks and bends after impacts.",
    ["Vibration at speed", "Slow air loss", "Visible bend or crack"])

add("shift_knob", "Gear Shift Knob", "interior",
    "Handle on top of the gear lever, often showing the gear pattern.",
    "Lets the driver select gears (manual) or drive modes (automatic).",
    "Centre console.",
    ["transmission"],
    "Cosmetic wear item.",
    ["Loose knob", "Worn or unreadable gear pattern"])

add("side_mirror", "Side Mirror", "exterior",
    "Door- or body-mounted mirror housing, often with power adjustment, heating, indicators and blind-spot lights.",
    "Gives the driver rear and side visibility.",
    "Front of each front door.",
    ["window_regulator"],
    "Keep glass clean; check fold and adjustment functions.",
    ["Glass loose or vibrating", "Power adjustment not working", "Cracked housing"])

add("spark_plug", "Spark Plug", "electrical",
    "Insulated electrode assembly screwed into the cylinder head.",
    "Creates the spark that ignites the air-fuel mixture in petrol engines.",
    "In the cylinder head, one (sometimes two) per cylinder.",
    ["ignition_coil", "distributor", "cylinder_head"],
    "Replace at the specified interval with the correct heat range and gap.",
    ["Misfire", "Hard starting", "Rough idle", "Poor economy"])

add("spoiler", "Spoiler / Rear Wing", "exterior",
    "Aerodynamic panel on the boot lid, roof edge or bumper.",
    "Manages airflow to reduce lift or drag; on many road cars it is largely cosmetic.",
    "Rear of the vehicle.",
    ["taillights"],
    "Check mounting points and seals for leaks into the boot.",
    ["Loose or rattling", "Water leaking around mounts"])

add("starter", "Starter Motor", "electrical",
    "High-torque DC motor with a solenoid that engages a pinion with the flywheel ring gear.",
    "Turns the engine over until it can run on its own.",
    "Lower side of the engine at the gearbox bell housing.",
    ["battery", "alternator"],
    "Usually replaced on failure; check battery and cables first when cranking is weak.",
    ["Click but no crank", "Grinding on start", "Slow cranking with a good battery", "Starter keeps running after start"])

add("taillights", "Tail Light", "exterior",
    "Rear lamp assembly with tail, brake, indicator and often reversing and fog lights.",
    "Makes the vehicle visible from behind and signals braking and turning.",
    "Rear corners of the vehicle.",
    ["headlights", "fuse_box"],
    "Check all functions regularly; replace cracked lenses to keep water out.",
    ["Bulb or LED segment out", "Moisture inside the lens", "Hyper-flashing indicator"])

add("thermostat", "Thermostat", "cooling",
    "Wax-pellet valve, sometimes electronically controlled, in the coolant circuit.",
    "Keeps coolant in the engine until it reaches operating temperature, then opens to send it to the radiator.",
    "Thermostat housing where the upper or lower radiator hose meets the engine.",
    ["radiator", "radiator_hose", "water_pump"],
    "Often replaced with the water pump or on fault.",
    ["Overheating (stuck closed)", "Engine slow to warm up and weak heater (stuck open)", "Erratic temperature gauge"])

add("torque_converter", "Torque Converter", "transmission",
    "Fluid coupling with impeller, turbine and stator, plus a lock-up clutch.",
    "Transfers and multiplies engine torque to an automatic transmission and lets the engine idle while the car is stopped in gear.",
    "Between the engine flex-plate and the automatic gearbox.",
    ["transmission"],
    "Correct transmission fluid type and service intervals matter.",
    ["Shudder at steady speed", "Slipping", "Overheating transmission", "Whining noise"])

add("transmission", "Transmission (Gearbox)", "transmission",
    "Gearbox: manual, automatic, dual-clutch or CVT.",
    "Changes gear ratios so the engine can operate efficiently across road speeds, and provides reverse.",
    "Directly behind the engine.",
    ["clutch_plate", "pressure_plate", "torque_converter", "shift_knob"],
    "Use the specified fluid and follow the service schedule.",
    ["Slipping or harsh shifts", "Delayed engagement", "Fluid leaks", "Whine or grinding", "Transmission warning light"])

add("vacuum_brake_booster", "Vacuum Brake Booster", "braking",
    "Diaphragm canister between the brake pedal and master cylinder using engine (or pump) vacuum.",
    "Multiplies pedal force so the driver needs less effort to brake.",
    "Firewall on the driver's side of the engine bay.",
    ["brake_caliper"],
    "Check the vacuum hose and check valve when pedal effort rises.",
    ["Hard brake pedal", "Hissing when pressing the pedal", "Idle changes when braking"])

add("valve_lifter", "Valve Lifter (Tappet)", "engine",
    "Cylindrical follower between cam and valve or pushrod; hydraulic lifters self-adjust clearance using oil pressure.",
    "Transfers cam lobe motion to the valve train.",
    "In the cylinder head or block, riding on the camshaft.",
    ["camshaft", "engine_valve"],
    "Clean oil of the correct viscosity keeps hydraulic lifters quiet.",
    ["Ticking or tapping at idle", "Misfire", "Noise that fades as oil warms"])

add("water_pump", "Water Pump", "cooling",
    "Centrifugal impeller pump, belt-, chain- or electrically driven.",
    "Circulates coolant through the engine, radiator and heater.",
    "Front of the engine, often driven by the timing or accessory belt.",
    ["radiator", "thermostat", "radiator_hose", "overflow_tank"],
    "Often replaced with the timing belt where the belt drives it.",
    ["Coolant leak from the weep hole", "Overheating", "Whining or grinding from the front of the engine"])

add("window_regulator", "Window Regulator", "exterior",
    "Mechanism (cable or scissor type) with an electric motor or hand crank.",
    "Raises and lowers the door window glass.",
    "Inside each door panel.",
    ["side_mirror", "fuse_box"],
    "Keep window channels clean; listen for grinding before it fails.",
    ["Window slow, stuck or crooked", "Grinding or clicking in the door", "Glass drops into the door"])

assert len(C) == 50, len(C)
out = Path(__file__).with_name("components.json")
out.write_text(json.dumps({"version": "1.0.0", "systems": SYSTEMS, "components": C}, indent=2), encoding="utf-8")
print(f"wrote {len(C)} components to {out}")
