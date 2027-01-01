# Queen Victoria RTS

**R7C · Long Live the Queen** is the first 1.0 release candidate. [Play on GitHub Pages](https://byron2306.github.io/Queen-Victoria-RTS/).

## Campaign

Choose Royal campaign → Kingdom map → Begin the march. Secure Westhaven and two foreign kingdoms to open the siege of Obsidian. A third passage changes the ending. Invasions require a breach and the final siege requires two. Defeating the enemy king wins immediately.

In battle, open **Orders** or press **O** to select troops, review orders, build, recruit or save. **U** undoes a queued order. **Home** finds Victoria. Drag or use the arrow keys to pan. Pinch or use **+** and **−** to zoom.

## Saving and recovery

The game keeps the current campaign and one prior checkpoint in browser storage. Journey decisions, purchases, deployments, court actions, siege orders, turn results and succession save automatically. Queued tactical orders are temporary. Retry restores the chapter muster after the journey.

- Choose **Orders → Campaign saves → Save & exit** to leave the battlefield.
- Choose **Export backup** there or in the title campaign menu before clearing browser data or switching devices. Use **Import backup** in the title campaign menu and review the campaign before restoring. Settings and the Hall of the Fallen remain on the original device.
- If storage is unavailable or another tab has changed the campaign, export a backup before leaving. Use a single tab for play. The game checks for stale saves before writing. Simultaneous browser writes are not transactional.
- If the latest checkpoint fails validation, the game offers the last readable checkpoint and shows a recovery notice. Keep independent exports for older campaigns.

## Development and release checks

Use Node 22 and run `npm ci`, `npm test -- --maxWorkers=1`, `npm run typecheck` and `npm run build`. Use `npm run dev` for local play. The Pages workflow publishes `dist` from the branch `agent/triptych-ideal-system-restoration` after checks pass.

The R7C tests play the opening battle through the turn controller on three difficulty levels. Tests of the twelve routes use controlled beacon ownership to exercise passage, siege and succession rules. Manual campaigns, assistive technology and physical phone performance still need playtesting.
