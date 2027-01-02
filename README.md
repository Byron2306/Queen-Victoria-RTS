# Queen Victoria RTS

**R11B · The Queen’s Eye** builds on the first 1.0 release candidate. [Play on GitHub Pages](https://byron2306.github.io/Queen-Victoria-RTS/).

## The Queen’s Eye

The camera opens on Victoria and keeps your place when the screen changes size. Teal bases identify the company, gold marks your selection and a coral point marks visible enemies. Tap **Orders → Find Victoria** or press **Home** to return to her.

On phones, turn sideways to play. The campaign menu puts **Resume campaign** beside **Kingdom map**. Short landscape screens keep weather and replay above the command tray. Orders, settings and court dialogs now keep touches off the underlying battlefield.

Resting mounts use the watch animation. Hoofbeats kick up dust during charges. Choose **Reduced motion** under **Settings** for still idle poses and no combat close-ups.

## The Royal Armoury

Battlefield loading now shows progress and offers a reload if a texture fails after retries. Smaller screens use a native-size board surface, fewer weather particles and less river foam. The mixer loads soldier voices on demand and keeps the eight most recent speech clips. Switching tabs pauses the music and suspends field audio. All sound settings remain available under **Settings**.

## The Queen’s Gambit

Hold the nine squares around a beacon with pawns. They absorb 5 damage per hit there and deal 4 extra. Knights deal 9 extra damage to defenders inside that zone. Bishops hit riders for 4 extra and rooks or royalty for 7 extra. Move an escorted rook within two squares of a fort to deal 2 siege damage with a clear shot.

When enemy control reaches two consecutive dusks, open **Orders → Marshal → View on board**. The Marshal points to the closest enemy beacon and counts how many you need to contest. Send anyone except the king into the zone before dusk. On Standard, bring enemy holdings below four. On Veteran, bring them below three.

## The Theatre of War

Visible cavalry attacks, fights with royalty or the current kingdom commander, decisive blows and heroic last stands get a tracking close-up. The view uses the chapter panorama and the same combat result as the board. A fallen soldier can still be rescued when the caption gives a deadline. A last stand consumes the oath and leaves the soldier at 1 HP.

Use **How to play → Hide close-ups** to stay on the board. At normal speed the camera briefly slows at contact. Choose **2×** to skip that slowdown or **Replay** to see the round again. Reduced motion disables close-ups and light mode keeps the smaller view.

## First command

Choose **First command · Tutorial** on the title screen. Turn a phone sideways for the battlefield. Tap a gold ring or use the matching command button to play six practice rounds. Lead Victoria to a beacon, pay for a pawn, deploy it, connect the frontier and spend the beacon income on Royal Decree before striking a practice raider. Exit returns to the title without saving the drill into your campaign. Finishing unlocks the Replay tutorial label.

Open **Orders** for a recommendation. The Marshal can identify a single square that would reconnect an isolated company, open a deployment choice or suggest a power. Victoria checks prices, capacity and unit limits before recommending a purchase. The Chancellor can take you straight to succession.

## Reading the battlefield

Select a soldier to trace the gold supply route. Red dashes show visible enemies that can strike the selected soldier now. A turquoise link marks a nearby friend providing protection. One, two and three stripes mark veteran, elite and guard rank. The segmented bar shows morale, with an upward chevron at 85 or more and a downward one below 30.

Red target badges predict damage after queued orders. **Orders → soldier** gives the remaining HP or a lethal forecast. These estimates use what Victoria can see. A hidden defender or an order that fails can change the result. During resolution, watch for a red warning ring before impact and a rescue deadline if someone goes down.

## The five fronts

- Westhaven has open fields and village barracks. Use the roads to advance pawns two squares.
- The Fjords have two Crown keeps in the passes. The beacons in older saves stay where they were.
- Sun Coast has tidal harbour approaches and batteries. New battles place the Crown beacons on the inner quays. Existing saves retain their original locations. Check flood timing before relying on a shallow crossing.
- In Green March the trees screen long sight lines. Hold three minor beacons at dusk to start the evacuation, then keep at least two clear for four more dusks. A setback pauses progress. Story needs only the first dusk.
- Obsidian has two defensive lines and ruined districts. Use the road past the battery to bring reserves forward. Breach two forts and hold four beacons, or breach four and hold three including a Crown. Regicide also wins.

Knights cost 14 Crown and bishops 16 after the first beacon. Rooks cost 32 after the second. Pawns, bishops and knights within two squares protect allies and keep Victoria and rooks at full strength. Any active Queen power cancels the unsupported damage penalty. Five supplied soldiers besides royalty increase bombardment from 2 to 3 damage. Story requires four.

On Standard and Veteran, stores cost 1 Crown per five held above 30, plus another 1 per three held above 40. Round each charge up. From round six an unnamed heir costs another point of income. These charges cannot eat into the first 30 Crown. Each new muster sets a fresh budget based on alliances and passage.

**Settings → Music** controls the score separately from speech and effects. Set it to zero for voices and effects alone. The eleven-track score responds to diplomacy, approaching enemies, coordinated attacks, casualties and the succession. The map and court temporarily take over the score. Use **Next track** to skip ahead. **Mute all sound** silences everything.

## Campaign guides

The map introduces travel, border costs and the final march as they become available. In battle, open **Orders → Royal Court** to review petitions and threats. Choose **Dynasty** to meet envoys and inspect the succession. **Orders → Siege camp** explains commander powers, the current breach requirement and how many shots the weakest standing fort needs. Locate is free. Fire and Intercept spend Crown immediately.

Choose **Next tip** to advance or **Skip guide** to fold the current guide. Reopen it with its **Guide** button. **Settings → Replay campaign guides** resets all introductions on this device without changing a campaign save.

## Campaign

Choose Royal campaign → Kingdom map → Begin the march. Secure Westhaven and two foreign kingdoms to open the siege of Obsidian. A third passage changes the ending. Invasions require a breach and the final siege requires two. Defeating the enemy king wins immediately.

In battle, open **Orders** or press **O** to select troops, review orders, build, recruit or save. **U** undoes a queued order. **Home** finds Victoria. Drag or use the arrow keys to pan. Pinch or use **+** and **−** to zoom.

## The Cost of the Crown

After the final siege, seal a succession and follow the company home. Choose a returning soldier, a fallen comrade or the entire company for the royal dedication. **Engrave & save** makes the choice permanent in this campaign. Replaying the film leaves both the sovereign and the dedication intact.

**Company book** opens the service records, field journals and memories of this campaign. Earlier completed saves can choose **View coronation → Honour the company** without repeating the siege.

## Saving and recovery

The game keeps the current campaign and one prior checkpoint in browser storage. Journey decisions, purchases, deployments, court actions, siege orders, turn results and succession save automatically. Queued tactical orders are temporary. Retry restores the chapter muster after the journey.

- Choose **Previous checkpoint** from the campaign menu or **Orders → Campaign saves**. Review the chapter, difficulty and round. You can export the older save or restore it. Restoring swaps the two saves, so you can undo recovery until the next autosave. Finish or undo queued orders first.
- Choose **Orders → Campaign saves → Save & exit** to leave the battlefield.
- Choose **Export backup** there or in the title campaign menu before clearing browser data or switching devices. Use **Import backup** in the title campaign menu and review the campaign before restoring. Settings and the Hall of the Fallen remain on the original device.
- If storage is unavailable or another tab has changed the campaign, export a backup before leaving. Use a single tab for play. The game checks for stale saves before writing. Simultaneous browser writes are not transactional.
- If the latest checkpoint fails validation, the game offers the last readable checkpoint and shows a recovery notice. Keep independent exports for older campaigns.

## Development and release checks

Use Node 22 and run `npm ci`, `npm test -- --maxWorkers=1`, `npm run typecheck` and `npm run build`. Use `npm run dev` for local play. The Pages workflow publishes `dist` from the branch `agent/triptych-ideal-system-restoration` after checks pass.

The R7C tests play the opening battle through the turn controller on three difficulty levels. Tests of the twelve routes use controlled beacon ownership to exercise passage, siege and succession rules. Manual campaigns, assistive technology and physical phone performance still need playtesting.


### Performance and recovery checks

Run `npm run profile:campaign` to time each round from commit through accelerated playback and checkpoint reload. Each chapter reports median, 95th percentile and maximum time in milliseconds, JavaScript heap after garbage collection and the largest checkpoint seen so far. Use a quiet machine and compare identical routes. This measures the headless controller and excludes drawing, audio and the time spent choosing commands.

After `npm run build`, run `python tools/armoury.py` with Python Playwright and its Chromium, Firefox and WebKit binaries installed. Pass engine names to run a subset. This serves the built game on loopback and creates an isolated browser profile for each engine. The test uses a nearby enemy pawn for a repeatable attack. It exercises corrupt-save fallback, touch controls, combat, resizing, reload and manual recovery. It reports resource body bytes at the first Orders button and samples animation frame intervals for four seconds each at idle and after committing. Browser automation on a shared host cannot establish physical phone frame rates or GPU memory usage.

### Repeatable campaigns

Run `npm run play:campaign` for the bishop route. Use `ARMY=original npm run play:campaign` for the Queen and rook control, and `ARMY=knight ROUTE=0,4,3,1,2 npm run play:campaign` for Green March first. These scripts issue legal orders through the controller, retarget visible enemies and reload each round. They never assign beacon ownership. They use a shared opening and fixed objectives, so the results do not isolate individual balance changes.

Run `npm run play:gambit` for 14 campaigns with up to four running at once. Choose a single run using `ARMY=original|pawn|knight|bishop|rook|mixed` and `DIFFICULTY=story|standard|veteran` (choose one value per variable). Mixed recruits a pawn, then a bishop and knight at the siege. The original company skips recruitment, powers and court decisions. The runner reports Veteran defeats separately from broken orders.

| Standard, five fronts | Total rounds | Obsidian rounds | Final Crown |
| --- | ---: | ---: | ---: |
| Original company | 64 | 21 | 34 |
| Bishop | 63 | 21 | 46 |
| Knight | 70 | 28 | 42 |
| Pawn | 65 | 23 | 42 |
| Rook | 64 | 22 | 43 |
| Mixed | 67 | 25 | 42 |

The bishop route took 5, 12, 14, 11 and 21 rounds. The original company needed nine bombardments across the campaign and the bishop route used four. On Veteran, the bishop route won the siege on round 21. Run `DIFFICULTY=veteran WING=0 npm run play:campaign` to see the cost of delaying the reserve and using the old approach. The enemy won on round 25. These are reproducible outcomes from one family of plans. They measure neither human win rates nor the best possible use of each unit.
