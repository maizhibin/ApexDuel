**English** · [简体中文](../VEHICLES.md) · [Back to Apex Duel](../../README.md)

# Garage and car setup

Select a car name on the grid to open the garage. In Solo, you set up P1's car. In Split Screen, each driver selects their own car name. You can race identical models with different liveries and tires.

1. **Cars.** Pick from 14 GT cars, 2 endurance prototypes and 1 Formula car. Drag the preview to rotate the car, or press Tab to focus the preview and use the left and right arrow keys.
2. **Livery.** Pick a paint color and pattern. Rotate the car to check the nose, sides and rear wing.
3. **Tires & Tuning.** Choose tires for the weather and adjust the lights, speed settings and front steering angle. The garage recalculates the performance bars for the model, tires and track conditions at the start. Longer bars mean better performance.

Move freely between these tabs. Use **Select car**, **Apply livery** or **Apply setup** to apply all your edits together. Close the garage or press Esc to discard pending edits. Any setup you explicitly saved in **Presets** stays in its slot. If your browser allows local storage, it remembers each driver's car, livery and tuning, plus the shared weather and time of day.

![BMW M4 GT3 EVO in the garage](garage.webp)

## Choosing a car

![All 17 Apex Duel cars and their liveries in the game](lineup.webp)

The BMW M4 is a good first choice when learning a circuit. For a change of pace, try the Mustang on Monza's long straights or practice rapid changes of direction in the Huracán at Silverstone.

![The four original APEX cars in the garage, Lyra GT, Vela GT, Orion P1 and Nova P1](apex-four.webp)

**APEX originals.** Look for the Lyra GT's long hood and four round headlights. It stays steady under heavy braking at the end of a straight. The short-wheelbase Vela GT changes direction quickly through linked bends.

Both seven-speed endurance prototypes put you lower in the cockpit. The Orion P1 has a slightly offset seat to the left and a long tail that helps it accelerate on straights. In the Nova P1, you sit in the middle between symmetrical front wheel arches, making it easy to hug the apex of a fast turn.

Solo matches you with cars in your class. Choose a prototype and the first rival drives the other prototype. The two models then alternate down the grid. Split Screen allows mixed classes. In each AI row, the left car matches the left player's class and the right car matches the right player's class.

| Car | Top speed | 0–100 km/h | 100–0 km/h | Cornering | How it drives in Apex Duel |
| --- | ---: | ---: | ---: | ---: | --- |
| BMW M4 GT3 EVO | 286 km/h | 3.04 s | 22.1 m | 1.93 g | Steady steering makes it easy to learn turn-in points and the racing line. |
| Mercedes-AMG GT3 | 292 km/h | 2.95 s | 22.9 m | 1.86 g | Strong on the straights. Brake early for tight turns. |
| Lamborghini Huracán GT3 EVO2 | 284 km/h | 2.81 s | 21.3 m | 2.02 g | Shortest stopping distance in GT. Suits linked corners. |
| Porsche 911 GT3 R | 285 km/h | 2.66 s | 21.8 m | 1.96 g | Quickest GT launch. Use it to gain places off the line. |
| APEX Formula 01 | 315 km/h | 2.17 s | 16.7 m | 2.61 g | Seven gears and strong downforce at speed. Suits a race against other Formula cars. |
| Ferrari 296 GT3 | 286 km/h | 2.75 s | 21.4 m | 2.00 g | Agile with strong brakes. Works well in tight left-right combinations. |
| McLaren 720S GT3 EVO | 289 km/h | 2.77 s | 21.7 m | 1.99 g | High-speed grip helps you carry momentum through sweepers onto straights. |
| Audi R8 LMS GT3 | 285 km/h | 2.84 s | 21.6 m | 1.98 g | Quick steering lets you clip the apex before getting back on the throttle. |
| Nissan GT-R NISMO GT3 | 288 km/h | 3.01 s | 21.7 m | 1.96 g | Stable under heavy braking at the end of a long straight. |
| Corvette Z06 GT3.R | 287 km/h | 2.70 s | 22.0 m | 1.94 g | Strong acceleration at low speed helps you pass on hairpin exits. |
| Aston Martin Vantage GT3 | 288 km/h | 2.94 s | 21.7 m | 1.97 g | Balanced braking and cornering for circuits that alternate fast and slow turns. |
| Ford Mustang GT3 | 296 km/h | 3.06 s | 23.2 m | 1.83 g | Highest GT top speed. Exploit long straights and leave plenty of braking room. |
| Lexus RC F GT3 | 290 km/h | 3.03 s | 22.1 m | 1.93 g | Smooth steering helps hold a steady line in medium- and high-speed bends. |
| APEX Lyra GT | 294 km/h | 2.89 s | 21.5 m | 1.98 g | Long wheelbase and front-mid-mounted V8. Turns in smoothly after heavy braking. |
| APEX Vela GT | 282 km/h | 2.72 s | 21.5 m | 2.00 g | Short wheelbase and quick steering for strings of lefts and rights. |
| APEX Orion P1 | 320 km/h | 2.44 s | 19.5 m | 2.21 g | Highest default top speed. Use the slipstream to pass on long straights. |
| APEX Nova P1 | 306 km/h | 2.30 s | 18.7 m | 2.32 g | Launches faster and stops in less distance than the Orion. Suits fast corners. |

The [garage performance tests](../../src/game/garage.ts) use clear weather, Racing Slicks and default tuning. Top speed is the car's default speed limit. Cornering measures theoretical lateral grip at 100 km/h.

Straight-line tests use the surface and direction of the start/finish straight at Yunfeng International, with no slipstream and a simulation step of 1/120 s. The acceleration test starts from rest at full throttle and stops the clock the first time the car reaches 100 km/h. It excludes the countdown. A separate test measures the distance from 100 km/h to a full stop under maximum braking. If you lower the speed limit below 100 km/h, the garage uses 80 km/h for these tests.

## Paint and liveries

Each car has **12 preset paint schemes and 6 patterns**, giving you 72 starting combinations. Select the primary color, accent color or race number to [customize your livery and choose a number from 01 to 99](LIVERY.md). Use the hue, saturation and lightness sliders or enter a hex color.

Appearance has no effect on lap times. Resetting the tuning keeps the car and its entire livery. Restoring the factory livery keeps your tires and driving assists.

![A split-screen race with custom liveries on the No. 71 BMW M4 and No. 08 APEX Nova](custom-liveries.webp)

The preset colors are Flame Red, Aurora Blue, Pearl White, Lime Green, Lava Orange, Electric Purple, Racing Yellow, Obsidian Black, Peacock Teal, Rose Pink, British Racing Green and Titanium Silver. For a split-screen race, try the same model and pattern in two contrasting colors.

| Pattern | Appearance |
| --- | --- |
| Team | Team emblems and fine pinstripes |
| Twin Stripes | Two broad stripes running the length of the body, with dark stripes on Pearl White and Racing Yellow |
| Slipstream | Dark diagonal panels with bright outlines |
| Checkered Flag | Black and white checks like the finish flag |
| Lightning | Bright zigzags running from nose to tail |
| Solid | Unbroken paintwork with the race number still visible |

During a race, tap the camera button or press C for P1 and M for P2 to cycle through chase, cockpit, windshield and front bumper views. Hold Shift while pressing the key to cycle backward. Chase view shows the tail and rear wing. Windshield view lets you see the design on the nose and your line through the next corner.

Move the right stick to look sideways, up or down. Release it to center the view. To check the gap behind you, hold the right stick button (R3), V for P1, N for P2 or the **Rear** button on a touchscreen. Releasing it restores your view. Each player controls their own camera in split-screen races.

## Tires and tuning

Automatic tire selection uses the weather at the start. You get Racing Slicks in clear weather, Sport Treads for showers, Full Wets in rain and Snow Tires in snow. You can also choose a tire manually. Rotate the preview to inspect the tread and lights. Drag the steering angle slider to see the front wheels at full lock.

![BMW M4 with Full Wets, automatic headlights, top speed, minimum cruise speed and front steering angle settings](tuning.webp)

To see how much time wheelspin can cost, put Drift Slicks on an automatic BMW M4 in snow and turn off TCS. The garage shows the actual time to reach the target speed, [33.83 s from 0–100 km/h](garage-snow.webp). Switch to Snow Tires and turn TCS back on and the same test takes just 4.88 s. These are in-game measurements. If a simulation reaches its safety cutoff, the garage displays **Not reached** for acceleration or **No stop** for braking.

The next test uses the same BMW M4 and the same straight-line method with full braking from 120 km/h. All stopping distances are in meters.

| Tire | Dry | Rain | Snow | When to use it |
| --- | ---: | ---: | ---: | --- |
| Racing Slicks | 30.9 | 62.1 | 98.2 | Strong dry grip for fast laps |
| Drift Slicks | 34.9 | 67.3 | 104.6 | Easier to slide the rear by adding throttle in a turn |
| Sport Treads | 32.6 | 42.9 | 68.6 | Good for launches and showers. The M4 reaches 100 km/h in 2.83 s in the dry. |
| Full Wets | 36.5 | 35.7 | 60.9 | More stable braking and steering in rain |
| Snow Tires | 39.7 | 44.7 | 45.0 | First choice in snow. You still need to brake early for corners. |

- **Top speed** ranges from 80 to 360 km/h and defaults to the selected car's top speed. Raising it also adjusts power and shift points. The surface and length of the straight affect whether you can reach the limit.
- **Minimum cruise speed** is off at 0. You can set it up to 150 km/h, at least 5 km/h below the top speed. Apply throttle to get moving. When you lift, the car maintains the set minimum. Braking cancels cruise. Keep braking to stop and reverse.
- **Steering lock** sets the low-speed angle at the center of the front axle, from 20° to 40° with a default of 32°. Ackermann geometry uses wheelbase and track width to turn the inside wheel farther than the outside one. You can turn the wheels at rest. Steering travel tapers off with speed. On release, Arcade briefly helps align the car with the track. Simulation centers only the front wheels. Tire grip limits how tightly you can turn in either mode.
- **Headlights** can be set to **Auto**, **On** or **Off**. Automatic lights come on at night and respond to precipitation and standing water during the day. Use H or J to switch the lights manually. Pause the race to return to automatic.

## Cornering and passing

- At low speeds on Skywing’s banking, gravity pulls you toward the inside. At speed it helps you turn. When the car slides across the track, the load from the banking depends on the speed along the course.
- Each wheel follows the surface independently on the original circuits. Watch a curb strike in slow motion to see the front and rear wheels lift in sequence while the suspension absorbs part of the step.
- Acceleration, braking and steering all draw on the same tire grip. Brake in a straight line before the corner and ease off as you turn in. Holding full brake while steering makes it harder to point the nose toward the apex.
- Cornering shifts load onto the outside tires. Their extra grip cannot fully offset the loss on the inside. As lateral acceleration rises, less grip remains for braking or accelerating. Lifting off gives you engine braking. Squeeze LT gently to add braking force smoothly.
- Controller steering adjusts to speed. Small stick movements give finer control at high speed. Releasing the stick centers the front wheels. Steer to align the car with the road and countersteer when needed. The garage steering angle still sets the low-speed limit. Sensitivity in [Controls](gamepad.webp) changes how the stick responds.
- Line up behind a rival on a straight. When **Drafting** appears, drag decreases. As you close in, leave enough space to pull out and keep accelerating with the speed you gained.
- To make a U-turn, start at one edge of a wide straight. Slow to about 15 km/h, use light throttle and hold full steering lock toward the other side. Ease off the steering just before you face the way you want to go. After turning around, you can drive against the race direction in a forward gear. Crossing the line the wrong way earns no lap.
- Tires lose grip on grass. The penalty grows as more wheels run wide. Scraping a barrier costs speed, and an off-center impact can spin the car.
- AI drivers plan speeds and braking points from track curvature and choose their line based on the space around cars ahead and alongside. Difficulty changes launch reaction, acceleration, braking points and corner speed. Players and AI share the same tire, aerodynamic, surface and collision models.

## Vehicle references

The project uses Three.js to model the bodies, rear wings, wheels, lights, cockpits and liveries. The 12 GT3 cars below take their shapes from real cars. The APEX lineup consists of original designs. Interiors are tailored to the game's field of view and screen sizes. The instruments and engine audio use the same simulated rpm.

Vehicle mass, power, rev limits, shift thresholds, tires and aerodynamics are tuned for in-game comparisons. The simulation uses a simplified tire model for the front and rear axles.

| Manufacturer source | Modeling and sound references |
| --- | --- |
| [BMW M Motorsport · M4 GT3 EVO](https://www.bmw-m.com/en/fastlane/motorsport/race-cars/bmw-m4-gt3-evo.html) | Body proportions, kidney grilles and turbocharged inline-six |
| [Mercedes-AMG Customer Racing · GT3](https://customerracing.mercedes-amg.com/en/mercedes-amg-gt3) | Long hood, vertical grille bars and naturally aspirated V8 |
| [Lamborghini Squadra Corse · Huracán GT3 EVO2](https://www.lamborghini.com/en-en/motorsport/motorsport-models/heritage) | Wedge profile, intakes, diffuser and naturally aspirated V10 |
| [Porsche Motorsport · 911 GT3 R](https://newsroom.porsche.com/en_AU/2022/motorsports/porsche-911-gt3-r-generation-992-customer-racing-car-premiere-29225.html) | Round headlights, rear-mounted six-cylinder engine and tail profile |
| [Ferrari · 296 GT3 launch materials, page 8](https://www.ferrari.com/content/dam/ferrari-fcom/old/pdf/2022_08_0220-20Ferrari20Q220202220Results20Press20Release.pdf#page=8) | Turbocharged V6 |
| [McLaren Customer Racing · 720S GT3 EVO](https://www.mclaren.com/cars/uk_en/customer-racing) | Low nose, headlight openings and side intakes |
| [Audi Sport · R8 LMS GT3 technical data](https://www.audi-mediacenter.com/en/audi-r8-lms-gt3-2020-12821/download#page=8) | Mid-mounted V10 and body proportions |
| [NISMO Customer Racing · GT-R NISMO GT3](https://www.nismo.co.jp/en/products/customerracing/racingcar.html) | Wide body, four round taillights and [twin-turbo V6](https://www.nismo.co.jp/en/products/customerracing/engine.html) |
| [Chevrolet Corvette Racing · Z06 GT3.R](https://www.chevrolet.com/motorsports/corvette-racing) | Mid-engine layout, nose and side intakes |
| [Aston Martin Racing · Vantage GT3](https://media.astonmartin.com/state-of-the-art-aston-martin-vantage-gt3-spearheads-new-era-in-top-flight-gt-racing/?lang=eng&view=cp) | Wide grille, long hood and twin-turbo V8 |
| [Ford Racing · Mustang GT3](https://www.fordracing.com/motorsport/sports-car-racing/mustang-gt3) | Long hood, three-part lights and naturally aspirated V8 |
| [Toyota Gazoo Racing · Lexus RC F GT3](https://toyotagazooracing.com/gt3/lexusrcfgt3/) | Spindle grille, body proportions and V8 |

[Vehicle data](../../src/game/vehicles.ts) · [GT body profiles](../../src/render/gt-shapes.ts) · [Prototype body profiles](../../src/render/prototype-body.ts) · [Paint and liveries](../../src/game/livery.ts) · [Weather and tuning](../../src/game/setup.ts) · [Tire and vehicle dynamics](../../src/game/dynamics.ts) · [Racing and collisions](../../src/game/race.ts) · [AI driving](../../src/game/ai.ts)
