# Fantasy Master

A computer app for fantasy sports, built for screens 1280 pixels and wider. Connect a Sleeper league and it shows the swaps worth making, lets you try them with one click or a drag, and tells you what they do to your chance of winning. It also ranks pickups and keeps a full breakdown of any player docked beside your lineup.

Keys: `1` to `5` switch sections, `↑` `↓` step through players, `/` finds a player, `C` asks your AI, and Ctrl or ⌘ `Z` undoes a swap.

Football, basketball, hockey, baseball and Premier League soccer all run on the same engine. The sport's roster slots, stats and labels live in [`src/sports.ts`](src/sports.ts).

This week lists each player's pros and cons, worked out in `scout` in [`src/engine.ts`](src/engine.ts). Tick up to five players anywhere in the app to compare them side by side.

## Trades, odds and next season

- **Draft room** ([`src/room.ts`](src/room.ts), [`src/ui/Room.tsx`](src/ui/Room.tsx)): follows a Sleeper draft or mock draft every three seconds and suggests picks, or runs a practice draft. One-season leagues use Sleeper's draft positions, dynasty leagues use FantasyPros expert rankings. `npx vite-node scripts/roomtest.ts -- 2020 2026 10` replays it: about 0.5 points more of weekly matchups than careful drafting by average position, better in 4 of 7 seasons, so treat it as equal.
- **Trades** ([`src/trade.ts`](src/trade.ts)): market value from FantasyCalc, plus what the trade does to both starting lineups. Suggested trades are fair on value and help both sides.
- **Keepers** ([`src/keepers.ts`](src/keepers.ts)): what a player would cost in next year's draft against the pick you give up. Sleeper does not expose the league's cost rule, so it is set on the page.
- **Season odds** ([`src/season.ts`](src/season.ts)): plays the remaining schedule and playoffs many times. From week 15 on it uses the real bracket.
- **Rivals** ([`src/rivals.ts`](src/rivals.ts)): position ranks, waiver and trade habits, and tips.

An undrafted Sleeper league opens straight into its draft room. Between seasons the weekly screens are hidden.

## Watchlist, Draft and Prospects

- **Watchlist**: star any player in the app, or search for any college football player. The list is saved in the browser.
- **Draft**: grades your league's own draft and every commonly drafted player since 2014. The method and its backtest live in `draft/` (pull request 1).
- **Prospects**: projects the 2027 college class through five NFL seasons. The method and its backtest live in `prospects/` (pull request 2). It only tied ESPN's board on past classes.
- **College stats** come straight from ESPN's site feeds in [`src/college.ts`](src/college.ts), with no key. The app checks when a screen opens, when you come back to the window, every 10 minutes, and every 90 seconds while a listed player's team is playing. ESPN adds a game to its season logs only after it ends, so live numbers come from the game's box score.

`src/data/` holds the two models' output. Rebuild it with `python3 scripts/models.py <prospects/data> <draft/page> <date>` after rerunning them. Redo the prospects after the January entry deadline and again after the April draft.

## Run it

```bash
npm install
npm run dev      # open the address it prints
npm test
npm run build    # static site in dist/, host it anywhere
```

`npm run build:file` writes the whole app as one file, `dist-file/index.html`. Open it by double-clicking; it loads live Sleeper data with no hosting.

Type your Sleeper username to see your leagues in every sport, then click one. You can also paste a league link and pick your team. The app reopens that league next time, and the menu under the league name switches or disconnects it. Sleeper needs no password. Its public API is read-only, so swaps you make here are a plan, saved in your browser. The app then lists what to change in Sleeper.

## Connect your own AI

The lineup, odds and reasons are calculated in the app and need no AI. An AI adds briefings, news checks and answers to questions. "Connect your AI" in the app ([`src/ui/AiSheet.tsx`](src/ui/AiSheet.tsx)) offers these, easiest first:

- **Paste into a chat**: copies the question and the league's numbers, then opens ChatGPT or Claude. Needs no setup.
- **Claude desktop add-on**: `npm run build:addon` writes `dist-server/fantasy-master.mcpb`, and the app offers it as a download. It runs on the person's computer, so nothing is hosted.
- **By link**: the same tools over HTTP ([`server/http.ts`](server/http.ts)), for claude.ai, ChatGPT and other MCP clients. The link has to be public, so this appears in the app only when it is built with `VITE_MCP_URL=https://your-host/mcp`. `npm run mcp` runs it locally, and `npm run build:vercel` lays out the app and the link for Vercel. OpenAI's help page lists custom MCP servers for Business, Enterprise and Edu plans, so other ChatGPT plans may not have them.
- **API key**: Anthropic or OpenAI, told apart by how the key starts. It stays in the browser and goes only to that company, who bills for use. Claude and ChatGPT subscriptions do not cover it.
- **As a claude.ai artifact**: `npm run build:artifact && npm run snapshot && python3 scripts/photos.py` writes `dist-artifact/`. That version answers through the viewer's own Claude account. Artifacts cannot call Sleeper, so it shows saved data.

The add-on and the link share six read-only tools in [`server/tools.ts`](server/tools.ts), which run the app's own engine: `list_leagues`, `get_my_team`, `compare_players`, `find_pickups`, `check_trade` and `league_outlook`. The link has no sign-in and stores nothing. It carries a Sleeper username, and Sleeper shows leagues to anyone who has one. Before opening it to the public, add a rate limit. Try a tool with `npx vite-node scripts/askmcp.ts -- <username or link> get_my_team`.

## How the calls are made

- Projections are Sleeper's, rescored with your league's settings. Where Sleeper has none (hockey, baseball), the app estimates from recent points per game and games this week.
- The lineup is the true optimum across every flex slot. Players whose games have started stay put.
- Floor and ceiling are 20th and 80th percentile outcomes.
- Recent form and matchup rank are shown as context but do not change the projection. `npm run backtest -- 2025 5 17` shows why: blending them in made projections slightly worse in both 2025 and 2026.
- The spread behind the start/sit odds was fitted on 2026. On 2025, which it never saw, calls rated 57% came true 56% of the time and calls rated 82% came true 84%.

## Limits

- ESPN's feeds are undocumented and could change or stop. The app then keeps showing the last stats it saved, with their time.
- `api.sleeper.com` projections and stats are what Sleeper's own app uses, but they are not in its public docs and could change.
- Only football has been backtested. Other sports use reasonable guesses for spread.
- Basketball and hockey weeks are totalled across games. Lock-in style leagues are not modelled.
