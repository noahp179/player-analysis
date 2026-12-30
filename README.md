# Fantasy Master

A computer app for fantasy sports, built for screens 1280 pixels and wider. Connect a Sleeper league and it shows the swaps worth making, lets you try them with one click or a drag, and tells you what they do to your chance of winning. It also ranks pickups and keeps a full breakdown of any player docked beside your lineup.

Keys: `1` `2` `3` switch screens, `↑` `↓` step through players, `/` finds a player, `C` asks Claude, and Ctrl or ⌘ `Z` undoes a swap.

Football, basketball, hockey, baseball and Premier League soccer all run on the same engine. The sport's roster slots, stats and labels live in [`src/sports.ts`](src/sports.ts).

This week lists each player's pros and cons, worked out in `scout` in [`src/engine.ts`](src/engine.ts). Tick up to five players anywhere in the app to compare them side by side.

## Run it

```bash
npm install
npm run dev      # open the address it prints
npm test
npm run build    # static site in dist/, host it anywhere
```

`npm run build:file` writes the whole app as one file, `dist-file/index.html`. Open it by double-clicking; it loads live Sleeper data with no hosting.

Type your Sleeper username to see your leagues in every sport, then click one. You can also paste a league link and pick your team. The app reopens that league next time, and the menu under the league name switches or disconnects it. Sleeper needs no password. Its public API is read-only, so swaps you make here are a plan, saved in your browser. The app then lists what to change in Sleeper.

## Claude

The lineup, odds and reasons are calculated in the app and need no AI. Claude adds briefings, waiver research with news search, and answers to questions. There are two ways to connect:

- **In the browser app**: add an Anthropic API key under the league menu, Claude. It stays in that browser and goes only to `api.anthropic.com`. Usage is billed to that key. A claude.ai subscription cannot be used here.
- **As a claude.ai artifact**: `npm run build:artifact && npm run snapshot && python3 scripts/photos.py` writes `dist-artifact/`. That version answers through the viewer's own Claude account. Artifacts cannot call Sleeper, so it shows saved data.

## How the calls are made

- Projections are Sleeper's, rescored with your league's settings. Where Sleeper has none (hockey, baseball), the app estimates from recent points per game and games this week.
- The lineup is the true optimum across every flex slot. Players whose games have started stay put.
- Floor and ceiling are 20th and 80th percentile outcomes.
- Recent form and matchup rank are shown as context but do not change the projection. `npm run backtest -- 2025 5 17` shows why: blending them in made projections slightly worse in both 2025 and 2026.
- The spread behind the start/sit odds was fitted on 2026. On 2025, which it never saw, calls rated 57% came true 56% of the time and calls rated 82% came true 84%.

## Draft pick grades

[`draft/`](draft/README.md) grades past PPR draft picks and tests the grades on seasons they were not built on. It did not beat ADP or expert rankings in one-season leagues. In dynasty leagues it beat dynasty ADP in all five drafts tested.

## Limits

- `api.sleeper.com` projections and stats are what Sleeper's own app uses, but they are not in its public docs and could change.
- Only football has been backtested. Other sports use reasonable guesses for spread.
- Basketball and hockey weeks are totalled across games. Lock-in style leagues are not modelled.
