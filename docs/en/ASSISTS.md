**English** · [简体中文](../ASSISTS.md) · [Back to Apex Duel](../../README.md)

# Driving assists

On the starting grid, select your car and open **Tires & Tuning**. **ABS** (anti-lock braking system) and **TCS** (traction control system) both start on. A yellow switch means the assist is enabled. P1 and P2 can choose different settings in Split Screen. AI drivers keep the defaults.

Each time you change a switch, the garage measures acceleration and stopping distance again. Select **Apply setup** to save your changes. Close the garage or press Esc to discard them. Resetting the tuning turns both assists back on and keeps your livery. If your browser allows local storage, it remembers each driver's choices for the next session.

On a controller, move between controls with the D-pad, press A to toggle a switch, Menu to confirm and B to cancel. Try a new circuit with both assists on. Once you know the braking points, turn off one assist at a time to feel the difference.

## Reading the alerts

On phones and tablets, look just to the right of the steering stick near the bottom of the screen for ABS, TCS and drafting alerts. In Split Screen, P1 sees alerts on the left edge and P2 on the right.

![On the same snowy straight, ABS is working on the left while the driver on the right needs to ease off the brake to release locked wheels](assists-braking.webp)

| Alert | What's happening | What to do |
| --- | --- | --- |
| ABS active | The tires are near their grip limit. ABS adjusts brake pressure so you can still steer. | Slow down earlier to leave grip for turning. |
| Locked · ease brake | With ABS off, the front or rear wheels have stopped turning while the car is still sliding. | Ease off LT. Once the wheels roll again, correct your line. |
| TCS active | The system is limiting torque at the driven wheels during launch or on corner exit. | Gradually add throttle as you straighten the steering. |
| Spin · lift off | With TCS off, the rear wheels are spinning faster and the tail can slide out. | Ease off RT and wait for grip to return before adding power. |

Green alerts show an assist at work. Orange alerts call for a correction from you. Controllers with trigger vibration give braking feedback through LT and acceleration feedback through RT. Keyboard and touch pedals apply full input, so try short taps on slippery surfaces or leave the assists on.

## Same car, different settings

These in-game measurements use the **BMW M4 GT3 EVO** at Yunfeng International, with automatic tire selection, default speed and steering settings, and a physics step of 1/120 s. Use them to compare setups in Apex Duel.

| Conditions | Automatic tire choice | 100–0 km/h braking distance, ABS on / off (m) | Peak sideways speed at full throttle on exit, TCS on / off (m/s) | Peak sideways speed at 52% throttle, TCS off (m/s) |
| --- | --- | ---: | ---: | ---: |
| Clear | Racing Slicks | 22.09 / 25.10 | 0.94 / 3.10 | 0.54 |
| Rain | Full Wets | 25.58 / 31.77 | 1.40 / 7.49 | 0.77 |
| Snow | Snow Tires | 32.25 / 42.46 | 2.45 / 9.66 | 1.65 |

The [garage test](../../src/game/garage.ts) applies full braking instantly at 100 km/h on the start/finish straight. A separate simulation uses progressive controller input. On snow with ABS off, the car takes about 42.35 m to stop with LT fully pressed and about 31.75 m at half travel. The controller briefly smooths the input, which explains the small difference from the instant full-braking test.

With ABS off, the racing line allows more distance for braking with locked wheels. Approaching Turn 1 at Yunfeng at 190 km/h, the first red section starts about 1 m earlier in the dry, 7 m earlier in rain and 15 m earlier in snow. Each driver gets their own cues. Hiding the line leaves both assists unchanged.

The [corner exit test](../../tests/assists.test.ts) starts 312 m into the lap, near the end of Turn 1, at 86.4 km/h. The stick stays 30% to the right for 50 steps and returns gradually to center over the next 70. The table shows the highest absolute sideways speed of the car during that second. A higher value means the tail is more likely to swing off line. During showers, water builds up on the track and then gradually dries out. The same trigger position can take you from a stable exit to a slide as grip changes.

## Time Trial

The game saves personal bests and ghosts separately for each circuit, direction, car, weather setting, time of day, [transmission](GEARS.md) and each of the four ABS/TCS combinations. In automatic mode you can still race older records with the same assist settings on the same version of a circuit. You can change tires, steering lock or speed limits and stay in the same record category.

If you turn either assist off before the start, the current combination appears beside the tire badge and in the **Personal best** header.
