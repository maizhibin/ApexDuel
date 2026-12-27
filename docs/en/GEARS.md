**English** · [简体中文](../GEARS.md) · [Back to Apex Duel](../../README.md)

# Sequential manual shifting

On the grid, select your car, open **Tires & Tuning**, turn on **MT Manual** and select **Apply setup**. On small screens, look for **Manual**. Automatic is the default. P1 and P2 can choose independently, and AI drivers always use automatic shifting. Close the garage or press Esc to discard your edits. Resetting the tuning restores automatic shifting and keeps your livery.

## Controls

| Device | Shift up one gear | Shift down one gear |
| --- | --- | --- |
| P1 keyboard | E | Q |
| P2 keyboard | P | O |
| Standard controller | A | B |
| Calibrated nonstandard controller | Confirm button | Back button |
| Touchscreen | + above the throttle | − above the steering stick |

In Solo and Time Trial, either keyboard layout works. In menus, A still confirms and B goes back. On a touchscreen, use another finger to tap a paddle while steering and accelerating. In Split Screen, use the controls in your own half of the screen.

![Touch paddles and shift prompts for two drivers in Split Screen](manual-paddles.webp)

Start in first gear when the light goes green. Just apply the throttle. Release and press the shift button again for each gear. The game ignores extra presses during a shift. Pausing or changing input devices clears any pending command.

As you come to a stop, the clutch disengages automatically and the gearbox returns to first. Keep braking after you stop to reverse. On a controller, hold LT down firmly for a moment. When you see **R**, apply the throttle to drive forward again.

## When to shift

| On-screen cue | What to do |
| --- | --- |
| Yellow ↑ Shift up | You're near redline. On a straight, you can keep the throttle open as you shift up. |
| Red Limit | You're at or near redline. Holding the throttle here causes repeated power cuts. Shift up to keep accelerating. |
| Yellow ↓ Shift down | Your gear is too high. Drop a gear for better acceleration out of the corner. Lower gears also give stronger engine braking when you lift. |
| Red Downshift blocked | A lower gear would over-rev the engine, so the gearbox holds its current gear. Brake first, then release and press the downshift button again. |

![P1 has tried to downshift too early. P2 is on the limiter in first gear.](manual-gears.webp)

Each car has its own six or seven gear ratios. Drive torque drops briefly during a shift, and the engine automatically blips the throttle on downshifts. The instruments and engine sound follow the revs. Upshifts take about 48 ms in a Formula car, 62 ms in an endurance prototype and 84 ms in a GT car. With vibration enabled, compatible controllers give a kick as the gear engages.

You still need to apply the throttle to activate minimum cruise speed. If the current gear cannot reach your cruise setting, shift up. Braking cancels cruise. The electronic speed limiter still applies. In rain or snow with [traction control](ASSISTS.md) off, try an early upshift on corner exit to reduce wheelspin.

## Shift timing in the BMW M4 GT3 EVO

The test runs the **BMW M4 GT3 EVO** at full throttle on the flat start/finish straight at Yunfeng International. It uses automatic tire selection, default speed settings, ABS and TCS on, and a physics step of 1/120 s. Each percentage is the car's speed as a share of the redline speed in the current gear.

| Conditions | Shift point | 0–100 km/h | Speed after 6 s | Gear |
| --- | --- | ---: | ---: | ---: |
| Clear | Stay in first | Unreachable | 73.07 km/h | 1 |
| Clear | 45% in each gear | 5.60 s | 104.48 km/h | 5 |
| Clear | 97.5% in each gear | 3.06 s | 166.84 km/h | 4 |
| Rain | 97.5% in each gear | 3.65 s | 155.21 km/h | 4 |
| Snow | 97.5% in each gear | 4.92 s | 121.48 km/h | 3 |

The [garage speed test](../../src/game/garage.ts) shifts at 97.5% in manual mode. In the [shift tests](../../tests/gears.test.ts) under the same conditions, staying in first on a clear day makes the speed fluctuate around 73–74 km/h.

On snow with TCS off, moving the shift point from 97.5% to 45% cuts cumulative wheelspin intensity over the first 6 s by about 55%. The car also reaches a lower speed, 89.59 km/h compared with 92.21 km/h. Choose how much acceleration to trade for stability based on the grip available.

## Time Trial

Automatic and manual transmissions have separate personal bests and ghosts. Each has four ABS/TCS combinations. Older setups default to automatic. To race previous records on the same version of a circuit, return to your original transmission and assist settings.
