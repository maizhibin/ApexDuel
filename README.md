# Apex Duel

**English** / [简体中文](README.zh-CN.md)

**[Play now](https://maizhibin.github.io/ApexDuel/?lang=en)** · **[Drive around West Lake](https://maizhibin.github.io/ApexDuel/?lang=en#city/hangzhou)** · **[Download the offline ZIP](https://maizhibin.github.io/ApexDuel/APEX-DUEL.zip)** · [Tracks](docs/en/choose-track.webp) · [Garage](docs/en/choose-car.webp) · [Mobile](docs/en/choose-car-phone.webp)

Race side by side with a friend, take on up to five AI drivers or chase your fastest lap. **Apex Duel runs in your browser** on desktop, iPhone and iPad, with no installation required.

Choose from **17 cars and 26 routes** across 13 circuits, each drivable in both directions. Local split-screen supports [two controllers](#controllers-and-device-switching) or a mix of controller, keyboard and touch input.

![Track selection at Yunfeng International](docs/en/choose-track.webp)

[Quick start](#quick-start) · [Daily races](#daily-races) · [Controls](#controls) · [Circuits](#circuits) · [Local development](#local-development)

The game uses your browser language on the first visit. Select **EN** or **中文** in the top bar to switch. Your choice is saved when browser storage is available. The switch reloads the game. Your saved cars, race settings and lap records are shared between languages. You can also open the game directly in [English](https://maizhibin.github.io/ApexDuel/?lang=en) or [Simplified Chinese](https://maizhibin.github.io/ApexDuel/?lang=zh-CN).

**Apex Duel · Nordschleife** — [Watch in landscape](https://maizhibin.github.io/ApexDuel/trailer/landscape.mp4?v=nordschleife) · [Watch in portrait](https://maizhibin.github.io/ApexDuel/trailer/portrait.mp4?v=nordschleife) · [Race the Ring at dusk](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E7%BA%BD%E5%8D%9A%E6%A0%BC%E6%9E%97%E5%8C%97%E7%8E%AF/forward/clear/dusk/solo/1/3/adaptive)

Select **Trailer** in the game for the 60-second cut with English subtitles. Follow the [20.832 km Nordschleife](docs/en/NORDSCHLEIFE.md) from Flugplatz to the banked Karussell and the final sprint. Select **Race the Ring** on the [end card](docs/en/trailer-player.jpg) or scan the code to preview one lap against three adaptive AI drivers.

Phones start in portrait, computers in landscape and tablets follow the screen orientation. Playback starts in HD (720p60). If it stalls, the player switches to a smaller SD cut (540p30, about 7.6 MB). Both can start playing while the video downloads. You can also choose the quality at the top of the player. Switching quality or orientation keeps your place. The video loads on demand and is omitted from the offline ZIP.

The screenshots in this guide use the English interface. The original video clips below use the Chinese interface.

[Rain and snow](docs/WEATHER.mp4) · [Dynamic racing line](docs/GUIDE.mp4) · [Cockpit view](docs/COCKPIT.mp4) · [Car and tuning guide](docs/en/VEHICLES.md)

![The full field of 14 GT cars, two endurance prototypes and one formula car](docs/en/lineup.webp)

## City series 01 · Hangzhou

[Start a solo drive around West Lake](https://maizhibin.github.io/ApexDuel/?lang=en#city/hangzhou) or choose **City → Hangzhou · West Lake** on the track page for a drive together. Start on Beishan Street, take Yan’an Road through the shopping district and watch the sun set behind Leifeng Pagoda on the way to Yanggong Causeway.

![West Lake in Apex Duel](docs/en/city-west-lake.webp)

Pass the Expo Museum and Baoqing Villa along the [Beishan waterfront](docs/en/BEISHAN-ART.md). Look for Shengli Theatre on Yan’an Road and the China Academy of Art on Nanshan Road. The [West Lake scenery guide](docs/en/WEST-LAKE-ART.md) pairs in-game views with location references.

- **Free drive** has no finish line. Turn onto side streets, follow a green taxi or wait for a bus at the lights. Choose Off, Light, Normal or Heavy traffic. Nine crossings on the loop have timed signals. On amber or red, a countdown appears and the guide ends at the stop line. Its color reflects speed and available grip. Tap the minimap or press **B** to open the [map](docs/en/city-map.webp), view photographs and choose from nine starting points, including the Expo Museum, Qianwang Temple and Guo Villa. Select [**＋ Streets**](docs/en/city-streets.webp) for a map spanning 920 m with local street names, buildings and traffic. Select P1, P2 or a stop to center the map. Each driver moves separately. Press **R** for P1 or **T** for P2 to rejoin the loop, or use Pause.
- **Lake race** keeps the field on the 12.192 km loop. Race in either direction with optional traffic. Choose **Time Trial** for a clear road.
- Streets, shorelines and building footprints come from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The game renders its own 3D scenery. Traffic, signal timing and street widths are simulated. See [data, credits and modeling notes](docs/en/HANGZHOU-DATA.md).

## Quick start

[Launch the game](https://maizhibin.github.io/ApexDuel/?lang=en) and follow [Quick start](docs/en/briefing.webp) to learn the controls and see how the racing line changes at three speeds through the same bend.

The guide opens on each visit. **Skip guide** dismisses it for this visit. Check **Don’t show on startup** to go straight to track selection in this browser. Open **? How to play → Quick start** to review it or uncheck the box to bring it back. Shared races, daily challenges and West Lake links take you straight to their destinations.

The speaker in the top right of Quick start controls both menu sounds and race audio. The page opens silently and remembers your mute choice in this browser. To limit movement, turn on Reduce Motion in your system settings. Arrow keys switch tracks and cars immediately.

To play offline, unzip the download and open `APEX-DUEL.html`. You can move that single file to another computer. It contains the code, fonts and textures. Both versions require WebGL 2 and hardware acceleration.

1. **Choose a track.** Filter by Originals, F1 tracks, Nordschleife or City. Swipe the cards or press ← and → to browse. Pick Forward or Reverse and check the route, length and elevation. Use the mode bar for Solo, Split Screen or Time Trial. The first visit defaults to a three-lap duel at Yunfeng International.
2. **Set up the race.** Open **Race setup** to change the lap count (1, 3 or 5), AI field and difficulty, weather or time of day. Confirm to save these settings. Solo and split-screen remember separate AI counts.
3. **Choose your car.** Select **Choose car** to enter the 3D garage. Switch between P1 and P2 for split-screen. Drag to rotate the model. Try three schemes for the selected model in [Livery](docs/en/LIVERY.md), mix 12 paints and six patterns, or customize the [base color, accent and number](docs/en/livery.webp) (01–99). Select **Tune** for tires, assists, headlights, speed limits and steering lock. Confirm to apply edits to that driver. Closing an editor discards its draft.
4. **Start the race.** Select **Start Race** on the car page or press Menu on the controller. While the track loads, [check the route and cars](docs/en/grid-intro.webp). Reversed routes are marked **Reverse**. Hold the throttle through the countdown to launch on green. Space or Menu pauses and resumes. Exit to the car page to try another car, or select **Back to tracks** to change the route.

![Choosing a car in the 3D garage](docs/en/choose-car.webp)

[Phone track selection](docs/en/choose-track-phone.webp) · [Phone garage](docs/en/choose-car-phone.webp) · [Starting grid](docs/en/grid.webp) · [Selection artwork and credits](docs/en/SELECTION-ART.md)

The browser remembers track, direction, mode and car choices immediately when local storage is available. Reopening the game shows the track page with your selections. **View grid** opens the starting grid for camera previews and records. Click the Apex Duel logo there to return to the track page. Shared races, daily links and the West Lake shortcut keep their dedicated previews. Choose your cars before entering a cup.

You can try a shared race in another tab while your current race stays on its original circuit. Changing cars, lights or modes in the older tab won't overwrite a circuit saved in the newer tab. If both tabs confirm race settings, the last confirmation wins.

A [storage warning](docs/en/storage-warning.webp) means you can still race in this tab. Before reloading, enable browser storage or free up space and confirm the settings again. The warning disappears when the save succeeds.

### Save liveries and tuning by model

Paint a BMW M4 pink with a lightning graphic and number 68, then switch to a Mercedes. The Mercedes keeps its own look and the BMW still wears 68 when you return. To give your fleet a team look, turn on **Global livery** in [Livery](docs/en/livery.webp) and confirm. Turn it off and confirm to restore each car’s own finish. P1 and P2 have separate switches, liveries and presets.

Each driver gets **three [preset slots](docs/en/garage-presets.webp) per model**. Select an empty slot in **Presets** to save the current livery, number, tires, lights, steering lock, speed limits, transmission, ABS and TCS. Saved presets survive closing the garage. Replacing or deleting a preset takes a second press.

For an appearance change alone, tap 01, 02 or 03 in **Livery**. To restore the tune too, load a slot in **Presets** and confirm with **Use car**. The same controls work [on phones](docs/en/garage-presets-phone.webp). A session-only change lasts until you reload the page.

### Race modes

| Mode | AI rivals | How it finishes |
| --- | --- | --- |
| Solo | 1, 3 or 5, with 3 by default | The first car across the line, human or AI, starts a 30-second countdown. Results appear as soon as everyone finishes. |
| Split Screen | None by default, or add 2 or 4 | The same 30-second limit applies. The finisher gets a close-up while the other driver stays in control. |
| Time Trial | None | Unlimited laps. Start from rest, then race a ghost of your best lap or your best individual sectors. |
| Cups | 5 in solo, 4 in split-screen | Three one-lap rounds. The highest points total wins. |

[Race five AI rivals at Skywing Speedway at dusk](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E9%A3%9E%E7%BF%BC%E9%AB%98%E9%80%9F%E7%8E%AF%E9%81%93/forward/clear/dusk/solo/1/5/easy). The finish camera cuts from a chase to 0.1× slow motion as fireworks and streamers fill the air. The race continues at full speed. [Live timing](docs/en/finish.webp) shows elapsed times, gaps and distances to go. Each cup round uses the same rules.

Once both local drivers finish, or once you finish in Solo, choose **Skip to results**, press **Enter** or use the controller’s confirm button. While someone is still driving, pause and choose **End race now** to stop early. At the cutoff or an early stop, unfinished drivers receive a DNF and rank by distance remaining. The [results](docs/en/results.webp) stay on screen until you choose what to do next.

[Race three Adaptive rivals at Yunfeng](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E4%BA%91%E5%B3%B0%E5%9B%BD%E9%99%85%E8%B5%9B%E9%81%93/forward/clear/day/solo/3/3/adaptive) or choose **Race setup → AI level**. **Adaptive** is the default for new saves. Rivals learn from your clean splits and commit to their pace for the last 160 m. Each column follows its own driver in split-screen. Existing saves keep their selected level.

For a fixed challenge, choose **Easy**, **Normal** or **Pro**. Pro brakes later and carries more speed through bends on closed circuits. Rivals match your class (GT, endurance prototype or Formula). If you raise the speed limit above stock, Pro and Adaptive rivals in your column can enter with the same upgrade.

Each AI driver has a distinct [line, braking strategy and approach to overtaking](docs/en/AI.md). Rivals slipstream on straights, check for room to run side by side and brake earlier in rain or snow. They use the same vehicle physics as you and get no catch-up boost.

The [live standings](docs/en/nordschleife-race.webp) show every driver’s gap to the leader, including AI. Gaps start in meters, switch to seconds when both cars have crossed the same point, and show laps when a car is lapped. Split-screen players share the standings and get their own drafting, TCS and ABS cues.

## Daily races

[Play solo](https://maizhibin.github.io/ApexDuel/?lang=en#today/solo) · [Race split-screen](https://maizhibin.github.io/ApexDuel/?lang=en#today/duel) · [Try a timed lap](https://maizhibin.github.io/ApexDuel/?lang=en#today/trial)

Each link opens a preview. Apply the settings to switch races. You can also choose a mode on the track page, open [Race setup](docs/en/daily.webp) and select the daily pick at the top. The button has a [shorter label on phones](docs/en/daily-phone.webp). Adjust the weather, direction or other options before confirming. Cancel to keep the previous race. Your car, tuning, racing line and ghost settings stay yours.

The schedule uses your device clock and changes at midnight Beijing time (UTC+8). Each mode gets a different circuit that day and covers all 26 routes in 26 days. Conditions change on the next rotation. Daily Nordschleife races are one lap. Time trials have no lap limit. Snow reduces the AI field. A race you've already confirmed stays put at midnight.

To race the same conditions with a friend tomorrow, copy the link from Race setup. That link stays fixed, while the three links above follow the daily schedule. Two-player races use local split-screen.

## Share a race

Open **Race setup**, make your choices and select [Copy link](docs/en/share.webp). The link uses the current draft. Confirm separately to save it as your own race. If the browser blocks clipboard access, copy the selected address manually.

Open the link on another device to [preview the race](docs/en/share-preview.webp). Apply it to save the new route and rules, or cancel to keep your existing settings. The link carries the mode, circuit, direction, weather and time of day. City links also include the drive mode and traffic level. Races include laps, opponent count and difficulty where applicable. Cars, assists, records and cup progress stay in each browser. Sharing a setup lets you compare runs. Head-to-head play takes place on one device.

| Preview a race | Conditions |
| --- | --- |
| [Aurora Bay at night](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E6%9E%81%E5%85%89%E5%86%B0%E6%B9%BE%E8%B5%9B%E9%81%93/reverse/clear/night/duel/5/4/normal) | Five reverse laps under clear skies. Two players and four Normal AI drivers. |
| [Nordschleife in the rain](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E7%BA%BD%E5%8D%9A%E6%A0%BC%E6%9E%97%E5%8C%97%E7%8E%AF/reverse/rain/night/solo/5/5/hard) | Five reverse laps at night against five Pro AI drivers. |
| [Star Harbor at dusk](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E6%98%9F%E6%B8%AF%E6%BB%A8%E6%B5%B7%E8%B5%9B%E9%81%93/forward/clear/dusk/trial/1) | Unlimited timed laps in the forward direction under clear skies. |
| [Skywing sprint](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E9%A3%9E%E7%BF%BC%E9%AB%98%E9%80%9F%E7%8E%AF%E9%81%93/forward/clear/day/duel/1/0) | A one-lap duel in clear daylight, forward direction, no AI. |
| [Mirror Lake in shifting weather](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E9%95%9C%E6%B9%96%E5%B1%B1%E5%9C%B0%E8%B5%9B%E9%81%93/reverse/showers/dusk/duel/5/4/normal) | Five reverse laps at dusk with passing showers. Two players and four Normal AI drivers. |

## Cup championships

Select the trophy in the top bar, then the number of players, difficulty and series. Your garage picks determine the six-car field for the whole cup. Return to the grid between rounds to adjust tires, headlights and controls. Each round sets its own route, direction and weather. Leaving the cup restores your regular race settings.

| Cup | Round 1 | Round 2 | Round 3 |
| --- | --- | --- | --- |
| Rookie Cup | Skywing Speedway | Yunfeng International at dusk | Silver Fir Circuit in reverse |
| Coast & Peaks | Star Harbor | Red Rock Canyon in reverse at dusk | Mirror Lake in showers |
| Grand Prix | Red Bull Ring | Shanghai International in night rain | Monza at dusk |
| Extreme Cup | Silverstone in reverse with night showers | Mirror Lake in reverse on snow | Nordschleife at dusk |

![All four cup series and their three rounds](docs/en/cups.webp)

Each round awards **10, 7, 5, 3, 2 and 1 points** in finishing order. Unfinished cars rank by distance covered. Ties go to the driver with more wins, then more second places and so on. The final round settles any remaining tie. The [standings](docs/en/cup-scores.webp) show round scores and overall positions.

Progress saves after each round. Reopen Cups to continue after a reload. Leaving mid-round means restarting that round. Series, player count and difficulty have separate saves. Restarting a cup requires confirmation and keeps each player's best finish. If browser storage is disabled, complete the cup in one tab.

## Time trials and ghosts

[Try Skywing Speedway](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E9%A3%9E%E7%BF%BC%E9%AB%98%E9%80%9F%E7%8E%AF%E9%81%93/forward/clear/day/trial/1). Choose **Apply** and **Start Trial**, or select **Time Trial** on the grid. The first lap starts from rest. Cross the line at speed to begin a flying lap. The clock resets each lap. Reversing across a timing point never awards a second split.

Each lap starts with the [Gold target](docs/en/MEDALS.md). The panel switches to Silver, then Bronze as each time expires. Matching a target counts. Even if you miss Bronze, finish the lap to start another attempt at Gold.

- **Best lap** replays your fastest complete lap. The ghost updates on the next lap whenever you beat your personal best.
- **Best sectors** restarts the ghost at each timing gate using your quickest run through that sector. Your three best sectors may come from different laps. Completed sectors count even if you stop before finishing the lap.
- **Time delta** compares your time at the same point on track. Green negative numbers mean you're ahead, red positive numbers mean you're behind. Crossing a timing gate briefly shows your sector comparison. Press **G** or use the pause menu to hide the ghost while keeping the delta. The ghost fades up close and has no collision or slipstream.

Pause and choose **End session** to [review your fastest complete lap, medal and sector bests](docs/en/trial-medals.webp). In the sector panel, S2 · L1 means you set your best second sector on lap one. Replay shows up to 20 seconds leading into your fastest finish. Slower attempts leave your personal records intact.

Open your records or select your best time at the top right of the grid. Each circuit keeps separate times by direction, car, weather, time of day, transmission and ABS/TCS combination. To challenge early records on the same version of a circuit, use automatic gears with both assists on. Tires and steering lock can vary within a group.

Times live in this browser. The most recently improved records have priority for ghost storage. A lap or sector lasting 24 minutes or more retains its time without a ghost. If storage is restricted, keep racing in the same tab. Switching back to racing restores your previous lap and opponent counts.

![Chasing a personal-best ghost from the cockpit with the time delta at the top left](docs/en/time-trial.webp)

## Weather and tuning

![Low sunlight, long shadows and reflections in standing water after a shower at dusk](docs/dusk.webp)

Combine clear skies, rain, snow or passing showers with daylight, [dusk or night](docs/en/LIGHTING.md). Showers come and go during the race. The surface stays wet after the rain stops and grip returns gradually. AI drivers and the racing line adapt their braking points as the track changes.

[Visibility in rain](docs/en/WET.md) changes too. In a GT car or prototype, switch to the cockpit or windshield view and follow a rival to see spray from the rear tires. Airflow pushes droplets toward the edges of the glass as you accelerate. Wipers switch to intermittent sweeps after the rain stops.

The [25-second gameplay clip](docs/WEATHER.mp4) uses scripted keyboard inputs in the offline build. It shows steering lock and headlights in the garage, a six-car split-screen start in night rain, then an overtake in a 911 on snow and a switch to the cockpit.

- **Tires.** Auto picks Racing Slicks for clear skies, Full Wets for rain, [Snow Tires](docs/en/snow.webp) for snow and Sport Treads for showers. Choose Drift Slicks to practice sliding the rear. You stay on the same set for the whole race.
- **[Driving assists](docs/en/ASSISTS.md).** Both players can toggle anti-lock braking (ABS) and traction control (TCS) independently in [Tires & Tuning](docs/en/assists.webp). Both default to on. To practice braking, switch ABS off on a snowy straight and ease off LT when the wheels lock. To practice corner exits, turn TCS off and squeeze RT gradually in the rain.
- **Braking feedback.** A light touch turns on the brake lights. Lockups, wheelspin and slides leave visible marks on dry pavement. Front and rear [brake discs](docs/brake-discs.webp) glow independently under heavy braking at speed and cool as you release the pedal. Heat is visual only, and the afterglow carries into replays and photos.
- **[Manual gears](docs/en/GEARS.md).** Enable MT in Tires & Tuning. Shift up/down with **E/Q** for P1 or **P/O** for P2. Either pair works in solo. On touchscreens use the [two paddles](docs/en/manual-paddles.webp). Watch for a yellow gear indicator as revs climb. If [downshift protection](docs/en/manual-gears.webp) kicks in, slow down first.
- **Headlights.** Auto turns them on at dusk, at night, in rain or snow and when showers leave water on the track. Press **H** in solo or on the left, **J** on the right, or select the lamp beside your timer. Restore Auto in the pause menu.
- **Speed and steering.** Set top speed to 80–360 km/h, minimum cruise speed to 0–150 km/h and front steering lock to 20°–40°. Cruise defaults to off. Once enabled, apply throttle to engage it and brake to cancel. See the [tire tests and tuning notes](docs/en/VEHICLES.md).

![Six cars on a wet night, with wipers on the left and headlight reflections on the right](docs/en/rain-night.webp)

## Dynamic racing line

The line starts on. Press **L**, select **Racing Line** on the toolbar or use Race setup or the pause menu. Both screens share the switch, but each calculates colors for its own car and speed. The browser remembers the switch when storage is available.

Approach wide, turn toward the inside apex, then let the car run wide on exit. [Arrows farther ahead](docs/en/approach.webp) preview the braking zone. The arrows just ahead of the car tell you what to do now.

| Color | What to do |
| --- | --- |
| Green | Your speed suits this section. Follow the line and watch traffic. |
| Yellow | Lift off the throttle and prepare to brake. |
| Red | Brake now with **S** on the left or **↓** on the right. The arrows turn green as you slow down. |

Faster approaches and tighter bends call for earlier braking. The guidance accounts for tire grip and braking capacity. You still steer, brake and avoid traffic. With the line off, turn, lift and brake cues remain at the top of the screen.

In this [scripted gameplay clip](docs/GUIDE.mp4), two BMW M4 GT3 EVOs enter the same right-hander. The left car has slowed to 135 km/h while the right car is still doing 193 km/h. The blue car brakes late and runs wide.

![The left screen has green arrows while the right screen still calls for braking](docs/en/guide.webp)

## Driving views

The first solo and P1 races start in the cockpit. P2 starts in chase view. Press **C** for solo or P1, **M** for P2, or tap the view button on your screen. Each press cycles through **Chase → Cockpit → Windshield → Bumper**. Hold Shift to cycle backward. The button names the next view. Each driver's preference is saved separately when storage is available.

Open [Controls](docs/en/camera-stability.jpg) with the gamepad icon, **I** or **Pause → Controls**. Choose P1 or P2. Each driver can combine either driving mode with any camera stability setting. Changes save automatically and stay with the driver when you switch input devices.

- **Camera stability** works in all four driving views. At **0%** the camera follows the nose directly. Raise the slider to soften quick left-right corrections. The camera catches up in sustained turns. **100%** also removes extra lean and shake. The default is **65%**, or **100%** with Reduce Motion enabled. The slider leaves steering unchanged.
- **Arcade** is the default. After you let go, the front wheels help line up the car with the track for up to 1.8 seconds. Steering again takes over immediately. You can still change lanes and turn around. The assist respects tire grip and stays off in reverse gear and in Free drive.
- **Simulation** centers only the front wheels on release. Steer to correct the car's heading yourself. Both modes share the same personal bests and ghosts.

Use the **right stick** to pan and tilt in any of the four views. Press and hold the stick (**R3**) to look back, then release to return to your view. On a keyboard, hold **V** for P1 or **N** for P2. On touchscreens, hold the rear-view button at the top of your pane. Both drivers can [look in different directions at the same time](docs/en/look-back.webp).

- The 14 GT cars have a left-hand seat and an interior mirror. The [two endurance prototypes](docs/en/apex-four.webp) have low, enclosed cockpits. The Orion P1 seat sits left of center. The Nova P1 and formula car put you in the middle. The formula car has mirrors on both sides and visible front wheels that steer and spin.
- [Windshield and bumper views](docs/en/front-views.webp) follow the car's heading. The windshield camera sits on the centerline, looking over the hood or formula nose. The bumper camera sits low with an unobstructed view of the road.
- Hold the throttle during the countdown to build revs. The car launches on green. The digital dash shows speed, gear, RPM, lap and pedal input. When you turn the wheel far enough to cover the dash, speed and gear also appear at the top right.
- Higher stability settings reduce added head movement under braking, through turns and over curbs. The system's Reduce Motion setting turns off that movement.

Watch the edges of your view for [Blind Spot Alerts](docs/en/SPOTTER.md). A single yellow arrow means a rival is closing from behind on that side. Two red arrows mean the car is alongside or about to overlap. Hold your line. Each screen calculates its own alerts. To turn them off, open Help with the question mark.

Each camera has its own [engine and track sound mix](docs/en/ENGINE.md). The gearbox stands out in the cockpit, while the exhaust and shifts come through more clearly in chase view. Curbs, puddles and tire slip sound distinct. Split-screen audio pans P1 left and P2 right. In solo, you can hear which side a nearby rival is approaching from.

Mirrors, puddle reflections and the main view independently choose how much detail to draw on rival cars. The game warms up chase and cockpit views before the start. Nearby cars and garage previews retain full detail. See the [six-car performance tests](docs/en/PERFORMANCE.md).

![P1 in the cockpit and P2 in chase view during a split-screen race](docs/en/duel.webp)

## Replay

Open Replay from the pause menu or the results of a race or cup round. It normally shows the last 20 seconds. A long finish window extends the clip to as much as 34 seconds so you can see the four seconds before the winner crosses and every subsequent finish. Choose a driver and switch to [Auto Director](docs/en/replay-director.webp) for close battles, heavy braking, cornering and finishes. You can also choose trackside, low chase, high chase or head-on shots and study how an AI rival takes a corner.

Press **C** to switch cameras, **↑/↓** to pick a driver, **S** to cycle speeds from 0.25× to 2×, **F** to jump to just before the finish and **V** to hide the controls. Replays are silent. Exiting returns to the previous menu with results and points intact. Leaving the race or reloading clears the replay.

[Eight seconds at Star Harbor](docs/replay.mp4) · [Portrait replay](docs/en/replay-mobile.webp) · [Controller and frame-by-frame controls](docs/en/REPLAY.md)

### Photo mode

Select a car and freeze the replay with the camera button at the top right, **P** on the keyboard or **Menu** on a controller. Drag to orbit, use the mouse wheel or pinch to zoom, then switch to pan for close-ups of lights and wheels. Choose 1920 × 1080 landscape, 1080 × 1920 portrait or the current screen ratio. Preview and save a PNG. Controls and the optional signature are hidden by default.

![Prototype number 19 at Aurora Bay at night, with the optional signature enabled](docs/en/photo-fjord.webp)

[Framing on a phone](docs/en/photo-phone.webp) · [Portrait example](docs/en/photo-portrait.webp) · [Photo controls](docs/en/PHOTO.md)

## Controls

### Controllers and device switching

Pair a Bluetooth controller or plug in its 2.4 GHz receiver. Bring the game tab to the front and press a button on each controller. Open Controls on the toolbar, press **I** or use the controller's **View** button to check the layout. You can also open Controls from the pause menu.

1. Choose P1 or P2 at the top right. Automatic switching is the default. Move the stick, squeeze a trigger or press a driving key to take over your car. Tap the track on your own side to bring the virtual stick back.
2. To lock the assignments, choose controller, keyboard or touch for each driver. Identical controllers get separate numbers. Select a device name to swap. With one controller, try assigning P1 to the keyboard and P2 to the controller.
3. Watch the input diagram as you move the stick and squeeze both triggers. Increase the dead zone if an input drifts at rest. Lower steering sensitivity if small corrections feel too sharp. Each driver's settings save separately. Disconnecting an active controller pauses the race. Center the stick and release the triggers after reconnecting.

![Two simulated controllers with live steering, right stick, R3 and trigger input](docs/en/gamepad.webp)

| Xbox layout | Action |
| --- | --- |
| Left stick | Steer gently for small corrections or push to the edge for full lock. |
| RT / LT | Accelerate / brake. Release RT, stop and hold LT deeply for about 0.32 seconds to reverse. |
| Y / LB | Next / previous camera. Each press switches once, even when held. |
| Right stick / R3 | Look around and adjust pitch / hold to look back, release to restore the view. |
| X / RB | Toggle headlights / shared racing line. |
| Menu / View | Advance to the garage, start, pause or resume / open Controls. |
| D-pad / A / B | Navigate or adjust / confirm / go back. A advances from tracks to cars. Press it again to start. |
| A / B while driving | Shift up / down in manual mode. |

The game reads the browser's [standard gamepad mapping](https://www.w3.org/TR/gamepad/#remapping). Two devices using the same connection can have different layouts. If asked to calibrate, release the stick and triggers, then follow the prompts for steering, throttle and brake. You can skip the right stick and other buttons, including rear view. Digital buttons have only on and off states. If the controller is missing, check that the operating system sees it, open the [HTTPS version](https://maizhibin.github.io/ApexDuel/?lang=en) and press a controller button.

Supported controllers give different short pulses for curbs, shifts and collisions. Trigger vibration can signal ABS through LT and traction control through RT. Support depends on the system, browser, controller and receiver. Set vibration strength to zero to disable it.

![Split-screen brake and throttle inputs on a sunset run through Red Rock Canyon](docs/en/gamepad-duel.webp)

### Keyboard and touch

| Driver | Throttle | Left | Right | Brake / reverse | Camera | Hold rear view |
| --- | --- | --- | --- | --- | --- | --- |
| Solo | W or ↑ | A or ← | D or → | S or ↓ | C | V |
| P1, left | W | A | D | S | C | V |
| P2, right | ↑ | ← | → | ↓ | M | N |

- **Turning around.** On a wide straight, slow to about 15 km/h, apply light throttle and hold the steering until the car turns around. Ease off the steering just before completing the turn, then fine-tune your heading. The racing line and corner prompts disappear while driving the wrong way. Crossing the line backward and retracing your path cannot earn extra laps.
- **Driving basics.** Automatic shifting is the default. Hold the brake past a full stop to reverse. Use the slipstream to pass on straights. Slow down before turning in and accelerate as you straighten the wheel.
- **Touch controls.** iPhone, iPad and other touch devices show a virtual stick automatically. Nudge it left or right for small corrections and push to the edge for full lock. With your right hand, hold the throttle and slide directly onto the brake [while continuing to steer](docs/en/touch.webp). Braking takes priority if you press both pedals. Hold the rear-view button to look back and release it to restore the previous view.
- **Two players.** Landscape gives each driver more room for a stick and pedals. In narrow portrait views the throttle sits above the brake. Simultaneous steering and pedal input for two drivers requires four touch points. System gestures can interrupt touches.
- **iPhone in landscape.** The game toolbar folds away after the start. Pause at the top center to adjust sound, open fullscreen help or exit the race. For more room in Safari, open the page menu on the left of the address bar, scroll down and choose Hide Toolbar.
- **Launch from the Home Screen.** In Safari, open the [published game](https://maizhibin.github.io/ApexDuel/?lang=en), choose Share → Add to Home Screen and enable Open as Web App if offered. Tap Add, then launch from the Apex Duel icon to hide browser toolbars. This shortcut still needs a network connection to load.

During a race, the HUD shows speed, gear, lap, time, live position and a minimap. P1 stays red and P2 blue on the map even with identical paint. Results include finish time and fastest lap. Race again to keep the same cars and rules, or exit to change cars or rules.

![A solo Huracán racing five AI opponents](docs/en/race.webp)

## Circuits

On the track page, choose an original circuit, an F1 circuit, the Nordschleife or City, then pick Forward or Reverse. The minimap keeps the same orientation. Turn cues, the racing line and AI adapt to the chosen direction. A short yellow bar under the lap count tracks your progress.

All seven originals have elevation changes. [Skywing’s four banked turns](docs/skywing-banking.webp) tilt inward by up to 18°. Test your top speed on the flat dockside straight at Star Harbor or compare uphill and downhill braking points across the 58 m elevation range at Red Rock Canyon.

For a night race, try [Aurora Bay](docs/en/AURORA.md) under clear skies. Climb past the lighthouse to a ridge 78 m above the start. A sharp turn by the bay awaits at the bottom of the long descent. Drive it in reverse for a sustained climb.

![Aurora Bay at night with its fishing village, lighthouse and ridge](docs/aurora-fjord.webp)

![Star Harbor, Red Rock Canyon and Mirror Lake](docs/en/original-circuits.webp)

Start with one lap on the [Nordschleife](docs/en/nordschleife.webp). Large screens show the elevation profile in the circuit picker. Corner signs and kilometer markers help you find your way. Watch for spectators waving flags in the [grandstands](docs/grandstand.webp) at the start.

![Six cars at the Nordschleife with live gaps, TCS and drafting cues in split screen](docs/en/nordschleife-race.webp)

The [Nordschleife](docs/en/NORDSCHLEIFE.md) follows OpenStreetMap geometry and elevation data from Rhineland-Palatinate. The 20.832 km lap spans about 293 m of elevation. Crests, compressions and the concrete troughs at both Karussells affect grip.

The [Grand Prix guide](docs/en/GRAND-PRIX.md) covers corners, elevation and timing gates at all four venues. Road gradients and banking come from LiDAR at Monza, Silverstone and the Red Bull Ring. Shanghai uses a profile fitted to published engineering and race data. The revised layouts keep lap times and ghosts separate from earlier versions. Try the [Red Bull Ring time trial](https://maizhibin.github.io/ApexDuel/?lang=en#race/1/%E7%BA%A2%E7%89%9B%E7%8E%AF%E8%B5%9B%E9%81%93/forward/clear/day/trial/1) to feel the climb to Turn 3 and the downhill braking zone for Turn 4. See [all circuits](docs/en/CIRCUITS.md).

| Circuit | Lap length | Difficulty or character |
| --- | ---: | --- |
| Skywing Speedway | 1.39 km | Beginner |
| Yunfeng International | 2.13 km | Standard |
| Silver Fir Circuit | 2.29 km | Advanced |
| Star Harbor | 4.470 km | High speed |
| Red Rock Canyon | 3.310 km | Technical |
| Mirror Lake | 3.918 km | Mountain |
| [Aurora Bay](docs/en/AURORA.md) | 4.390 km | Coastal climbs |
| Monza | 5.793 km | Standard |
| Silverstone | 5.891 km | Advanced |
| Shanghai International | 5.451 km | Advanced |
| Red Bull Ring | 4.326 km | Standard |
| Nürburgring Nordschleife | 20.832 km | Expert |
| [Hangzhou · West Lake](docs/en/HANGZHOU-DATA.md) | 12.192 km | City |

## Local development

Apex Duel uses TypeScript, Three.js and Vite. To run from source, use Node.js 24 and pnpm 12.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local address printed in the terminal. Run `pnpm build` to produce the portable `dist/APEX-DUEL.html` and the static site at `dist/index.html` with its assets. Preserve relative paths when deploying. The site bundles Three.js separately for caching. The portable file embeds resources through a [separate in-memory build](https://vite.dev/config/build-options.html#build-write).

The [GitHub Actions workflow](.github/workflows/pages.yml) runs checks, unit tests and a build on pull requests. After a merge to `main`, it reruns checks, packages the offline version and publishes `dist` to GitHub Pages. To redeploy manually, run the workflow on `main` in Actions.

| Command | Coverage |
| --- | --- |
| `pnpm check` | Biome formatting and lint checks, plus TypeScript type checking. |
| `pnpm test` | Dry, wet and snowy conditions, automatic headlights, five tire types, speed limits, cruise, steering lock, racing line, gears, slides, slipstream, collisions, avoidance, lap counting and results. |
| `pnpm test:field` | Three- and five-lap simulations. Clear by default. Append `rain`, `snow` or `showers` to change conditions. Human inputs stay neutral while the tests check numerical stability, track bounds and AI finishes across vehicle classes. |
| `pnpm test:field --quick` | 832 three-lap races covering both directions on all 13 circuits, four weather settings, four AI levels and full solo and split-screen fields. |
| `node --experimental-strip-types scripts/trial-references.mjs --check` | Rerun 1,768 reference laps and check that they stay on track and match the medal benchmarks. |
| `pnpm test:browser` | Rebuild and run Playwright checks for trailer format, direction, paint and liveries, camera warm-up, weather, lighting, tuning, racing line, solo and split-screen finishes, AI, pause, offline loading, simulated dual controllers, hot-plugging, calibration, mixed inputs, touch layouts and fullscreen. |

Browser tests use an installed Chrome on macOS by default. Set `PLAYWRIGHT_EXECUTABLE_PATH` to supply a Chromium executable. If neither is available, run `pnpm exec playwright install chromium`. Set `WEBKIT_EXECUTABLE_PATH` to a Playwright WebKit launcher to add WebKit tests. Simultaneous touch tests use the Chrome DevTools Protocol.

### Interface languages

Use `?lang=en` or `?lang=zh-CN` before the `#race/` or `#today/` part of a URL. A supported URL language overrides the saved choice for that visit. Otherwise the game checks `apex.language` and the browser language, with English as the fallback. The language switch is available on the starting grid in the web and portable builds. Race links copied from the game leave the language up to the recipient.

[Language selection](src/i18n.ts) and the [English messages](src/english.ts) are bundled with the game. Keep saved circuit names and link identifiers unchanged. Translate display names at the point of use and check both the [language tests](tests/language.test.ts) and the [browser tests](tests/language.spec.ts).

### Footage, assets and notices

The [cockpit clip](docs/COCKPIT.mp4) and [early GT race](docs/GT-RACE.mp4) were captured from the offline build with scripted keyboard input and in-game synthesized effects. They include garage, start, overtaking and finish footage. The [original formula duel](docs/APEX-DUEL.mp4) documents an earlier build.

Cars and venues are modeled in code. The [art notes](docs/en/ART.md) list the distant scenery textures and their generation prompts. Third-party library and font licenses ship in `dist/NOTICE.txt` and are embedded in the portable HTML file.
