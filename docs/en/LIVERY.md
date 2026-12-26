**English** · [简体中文](../LIVERY.md) · [Back to Apex Duel](../../README.md)

# Custom liveries in Apex Duel

Select P1's or P2's car on the grid, then open **Garage → Livery**. Each driver has their own colors, pattern and race number. These carry over when you change cars.

1. Start with one of 12 color schemes and 6 patterns. **Twin Stripes** and **Lightning** show the second color clearly. **Solid** keeps the body in the primary color and uses a custom accent on details such as the mirrors and rear wing edges.
2. Select **Base** or **Accent** and drag the hue, saturation and lightness sliders. You can also enter a six-digit hex color such as `#222651`. The double arrow in the middle swaps the two colors.
3. Select **Number** and use the slider or type a number from 01 to 99. Drag the car to check the sides and rear. GT cars carry numbers on the doors, Formula cars on the nose and sidepods, and prototypes on the nose and sides. In chase view you can also see the number plate on the rear wing.
4. Select **Apply livery** to save it and return to the grid. Closing the garage or pressing Esc discards the current edits. When the browser allows local storage, both drivers' choices return when you reload or revisit the site.

**Keyboard** users can press Tab to move between controls and the left and right arrows to adjust a slider. After typing a color or race number, press Enter to return to the slider.

**Controller** users can move the focus with the D-pad and press A to select. Left and right adjust the current slider. Up and down move between sliders. Menu confirms the garage selection and B cancels it.

**On a phone**, tap or drag the controls. The 3D preview stays visible in portrait and landscape.

## What changes and what stays

| Action | What changes | What stays |
| --- | --- | --- |
| Select **Presets** in the livery editor | The list of colors and patterns reopens | Your current draft |
| Choose a preset paint again | Both primary and accent colors return to the preset | Pattern, race number and tuning |
| Change the pattern | The stripes, checks or other graphics change | Colors, race number and tuning |
| Select **Factory** in the editor | The driver's original colors, team pattern and race number return | Car model and tuning |
| Reset **Tires & Tuning** | Factory tuning returns | Car model, colors, pattern and race number |

Race numbers are visual identifiers. Both drivers can choose the same number. The game still tracks places and times by driver. Custom liveries leave performance, AI opponents and personal lap record categories unchanged.

## Recreate the two liveries in the screenshot

| Driver | Car | Base | Accent | Pattern | Race number |
| --- | --- | --- | --- | --- | --- |
| P1 | BMW M4 GT3 EVO | `#222651` | `#FBBC3A` | Twin Stripes | 71 |
| P2 | APEX Nova P1 | `#F82759` | `#51DDE6` | Lightning | 08 |

![Both liveries in the garage and in the same split-screen race, with 71 and 08 on the rear wings](custom-liveries.webp)

## Implementation and regression tests

The game keeps the existing `setup` array in `apex.garage.v1` and the original `paint` and `pattern` indices. Each driver can also save the optional fields `primaryColor`, `accentColor` and `raceNumber`. Colors use `#rrggbb`. Race numbers are integers from 1 to 99 and display as two digits. The loader validates each field separately and falls back to the corresponding presets for missing or invalid values in older saves.

The garage keeps one preview car while you edit. If the model, tires and pattern stay the same, changing colors or numbers reuses the geometry, materials and texture canvases. The showroom also reuses shadows while the body shape stays the same. Confirming transfers the preview car to the track. Canceling releases the draft. The game draws every pattern and number locally, including in the single-file offline edition.

Run `node --experimental-strip-types --test tests/livery.test.ts` for the unit tests. Run `pnpm build` followed by `pnpm exec playwright test tests/livery.spec.ts` to check the number textures uploaded to the showroom and track, GPU resource reuse while editing, restoration after a reload, touch layouts and controller input.
