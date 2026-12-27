**English** · [简体中文](../REPLAY.md) · [Back to Apex Duel](../../README.md)

# Race replay

After the start, open **Replay** from the pause menu or the results screen. The replay keeps up to the last 20 seconds. Early in the race it starts at the green light. It fills the screen so both players in a duel can watch the same corner together.

- Select P1, P2 or any AI car in the driver menu. Time trials show only your car. Pause for the latest 20 seconds, or end the session to replay the final 20 seconds of your fastest lap.
- Choose **Auto Director** from the camera menu or press **LB** once on a controller from the default view. The upper left shows the current shot. Select another camera to stop automatic cuts.
- The trackside camera pans from beside the barrier. Use low chase to study corner exits, high chase to see the whole field, or a head-on tracking shot to see the nose of the car and its pursuers.
- Drag the timeline to seek and choose 0.25×, 0.5×, 1× or 2× playback. The lower left shows the selected car's speed. If a driver's finish falls within the clip, a checkered flag appears. Tap it to start about three seconds before that driver crosses the line.
- Tap the eye in the upper right to hide the controls. Tap the picture to bring them back. Exiting restores the pause menu or results screen. The race clock stays stopped until you resume the race.
- Tap the camera to freeze the frame and enter [photo mode](PHOTO.md). Orbit the car, take a picture and return to the same point in the replay.
- With **Reduce Motion** enabled on your device, the replay waits on its first frame until you press play. Switching to another window or tab also pauses playback.

![A trackside shot at Star Harbor](replay.webp)

## Auto Director

When two cars stay close, the camera frames them together. As they pull apart, it returns to the selected driver. Heavy braking brings a rear three-quarter view, while linked corners can trigger an elevated shot of the racing line. The camera moves lower near lighting gantries and bridges to keep the car in view. On straights it alternates between front and rear shots.

If the clip includes the selected driver's finish, the camera moves alongside the line before the crossing. In a duel, switch drivers to watch each finish separately. Seek back to the same point to watch in slow motion, hide the controls or frame a photo.

![Auto Director following a six-car night race at Aurora Bay](replay-director.webp)

The director uses only recorded positions, speeds and braking data. It plans a driver's shots the first time you use it for that driver. Replaying the same clip preserves the cut points. The director leaves driving, results and personal saves untouched.

## Shortcuts

| Action | Keyboard | Standard controller |
| --- | --- | --- |
| Play, pause or restart at the end | Space | A |
| Seek back or ahead by 2 seconds | ← / → | D-pad left / right |
| Step back or forward one frame | Comma / period | — |
| Jump to the start or end | Home / End | — |
| Cycle cameras | C | Y for next, LB for previous |
| Select a driver | ↑ / ↓ | D-pad up / down |
| Cycle playback speed | S | X |
| Jump to the finish | F | View |
| Hide or show controls | V | RB |
| Enter photo mode | P | Menu |
| Exit replay | Esc | B |

## Seeing the brake discs glow

In a clear night race, brake hard at the end of a long straight, then replay that section. Switch to the trackside camera and slow playback. As the car turns side-on, look through the spokes for the red glow of the brake discs. When you release the brakes, the tail lamps return to their normal brightness while the discs stay deep red for a little longer.

![M4, Formula car and Nova P1 from top to bottom, with brief low-speed braking on the left and heavy high-speed braking on the right](../brake-discs.webp)

These replay captures come from the same point on Star Harbor. The test set an initial speed for each car, then used the game's physics to slow it to about 65 km/h. The left column starts braking at about 86 km/h. On the right, the M4 and Nova start at about 266 km/h and the Formula car at about 302 km/h. The brakes are applied in both columns. Front and rear discs heat up by different amounts.

The game updates heat 120 times per second, using actual braking force, wheel rolling speed and airflow cooling for each axle. When a wheel locks and stops turning, its disc absorbs less energy. Heat is a visual effect only. It leaves braking distances, grip and lap times unchanged and does not represent measured temperatures on real cars.

## Recording and playback

The game samples the race 30 times per second. A fixed-size memory buffer stores every car's position, orientation, steering, separate front and rear wheel travel, front and rear disc heat, braking and headlight states. It also stores precipitation and standing water. Six race cars use about 470 KiB with traffic off. West Lake also records the position, speed, heading and braking of each traffic vehicle. The six-car buffer uses about 2.5 MiB with Normal traffic and 3.8 MiB with Heavy traffic. Two-player free drive with Heavy traffic uses about 4.0 MiB, including traffic on side streets, world positions and jumps between stops.

Opening the replay copies the buffer and adds the exact state at the pause or finish. During playback and seeking, the game interpolates between adjacent samples and reconstructs each car's heading and pitch along the circuit. The recorded heat of each axle follows the playback position, including when paused, scrubbing backwards or playing in slow motion.

Replays are silent and reuse the race scene and car models. Live tire marks, smoke, dust and the personal-best ghost are hidden. Physics and AI stay paused. Playback leaves scores and saved progress unchanged. Restarting, returning to the grid or refreshing the page clears the current replay. Replays also work in the single-file offline edition.

## Verification

Run `node --experimental-strip-types --test tests/replay.test.ts tests/brakes.test.ts` to check the recording window, interpolation of car poses and lights, disc heat, live tire marks and smoke, isolation of race results and camera framing. Run `pnpm test:browser tests/replay.spec.ts` to check two-player and AI races, controller and keyboard controls, touch-screen rotation, the offline edition, time trial replays and the return to play.
