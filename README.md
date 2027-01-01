# Queen Victoria RTS

**R8C · The Cost of the Crown** builds on the first 1.0 release candidate. [Play on GitHub Pages](https://byron2306.github.io/Queen-Victoria-RTS/).

## First command

Choose **First command · Tutorial** on the title screen. Turn a phone sideways for the battlefield. Tap a gold ring or use the matching command button to play six practice rounds. Lead Victoria to a beacon, pay for a pawn, deploy it, connect the frontier and spend the beacon income on Royal Decree before striking a practice raider. Exit returns to the title without saving the drill into your campaign. Finishing unlocks the Replay tutorial label.

In a normal battle, **Orders** gives advice based on supply, ready troops, income and queued orders.

**Settings → Music** controls the score separately from speech and effects. Set it to zero for voices and effects alone. The seven-track rotation lasts about 15½ minutes, including *The Cartographer*, *The Privy Garden* and *Before the Walls*. Use **Next track** to skip ahead. **Mute all sound** silences everything.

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

- Choose **Orders → Campaign saves → Save & exit** to leave the battlefield.
- Choose **Export backup** there or in the title campaign menu before clearing browser data or switching devices. Use **Import backup** in the title campaign menu and review the campaign before restoring. Settings and the Hall of the Fallen remain on the original device.
- If storage is unavailable or another tab has changed the campaign, export a backup before leaving. Use a single tab for play. The game checks for stale saves before writing. Simultaneous browser writes are not transactional.
- If the latest checkpoint fails validation, the game offers the last readable checkpoint and shows a recovery notice. Keep independent exports for older campaigns.

## Development and release checks

Use Node 22 and run `npm ci`, `npm test -- --maxWorkers=1`, `npm run typecheck` and `npm run build`. Use `npm run dev` for local play. The Pages workflow publishes `dist` from the branch `agent/triptych-ideal-system-restoration` after checks pass.

The R7C tests play the opening battle through the turn controller on three difficulty levels. Tests of the twelve routes use controlled beacon ownership to exercise passage, siege and succession rules. Manual campaigns, assistive technology and physical phone performance still need playtesting.
