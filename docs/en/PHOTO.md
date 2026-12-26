**English** · [简体中文](../PHOTO.md) · [Back to Apex Duel](../../README.md)

# Photo mode

Pause a race or finish it, open **Replay** and select the car you want to photograph. When the moment looks right, tap the camera in the upper right to freeze the frame. You can photograph any player or AI car.

Drag horizontally to orbit the car and vertically to adjust pitch. Pinch on a phone or use the mouse wheel on a computer to zoom. For a close-up of a wheel, headlight or rear wing, zoom in, tap **Pan** and drag the detail into frame. Tap **Pan** again to resume orbiting. **Reset** restores the initial angle, distance and framing center.

![Framing a BMW M4 at Aurora Bay on a phone](photo-phone.webp)

## Capturing and saving a photo

- The screen option keeps the current aspect ratio and sets the long edge to 1920 pixels. Landscape exports at 1920 × 1080 and portrait at 1080 × 1920. The black bars you see while framing stay outside the photo.
- Photos export without an overlay by default. Turn on **Signature** using the checkered flag to add the game name, circuit, reverse indicator when applicable, driver, car and speed along the bottom.
- Tap **Capture** to preview the full-resolution image, then **Save Image** to download a PNG. On mobile, you can also press and hold the preview to save it. Return to framing to make adjustments without losing the current settings.
- Return to the replay to find the same driver, camera and playback position. Press play to continue. Taking photos leaves the race clock and saved progress untouched. Images are generated on your device, including in the standalone offline edition.

[Aurora Bay landscape sample](photo-fjord.webp) · [Monza portrait sample in night rain](photo-portrait.webp) · [Replay controls](REPLAY.md)

## Shortcuts

| Action | Keyboard | Standard controller |
| --- | --- | --- |
| Enter photo mode from replay | P | Menu |
| Adjust orbit and pitch, or pan | Arrow keys | D-pad |
| Zoom out or in | − / + | LB / RB |
| Switch between pan and orbit | M | Menu |
| Cycle aspect ratios | F | Y |
| Toggle signature | I | X |
| Reset framing | R | View |
| Capture, or save from the preview | Space | A |
| Go back one step | Esc | B |

## Verification

Run `node --experimental-strip-types --test tests/photo.test.ts` to check aspect ratios, framing near barriers and on slopes, and restoration of the replay camera projection. Run `pnpm test:browser tests/photo.spec.ts` to check exported image dimensions and content, signatures, controllers, offline touch controls, orientation changes and the return to replay.
