# Frog Fortune

A 3 × 3 scratch-card casino game set in a magical frog pond. React 19, TypeScript, Vite, SCSS, Framer Motion, HTML5 canvas scratching and Lucide icons.

## Run it

```bash
npm install
npm run dev        # http://localhost:5180 on the Game Engine API (start it first on port 5003)
npm run dev:demo   # http://localhost:5180 in demo mode, no backend needed
npm test           # game logic, demo maths and state machine
npm run build      # production build in dist/
```

`npm run dev` sends `/api` through Vite's proxy to the Game Engine API at `http://localhost:5003` (set `FF_ENGINE_URL` for another address). Without a `?token=` it asks the API for a demo player (`/api/dev-token?gameId=frog-fortune`, Development and Staging only). Production builds (`npm run build`) use the API at `https://demogameapi.easygamesdemo.co.za` (`.env.production`).

### Demo mode extras (address bar)

| Parameter | Effect |
|---|---|
| `?outcome=bonus` | Every card triggers the Royal Pond. Also `lose`, `greenFrog`, `pinkLily`, `double`, `dragonfly`, `chest` |
| `?balance=50` | Starting demo balance |
| `?fail=start` | Buying a card fails, to see the error state. Also `session`, `complete` |

## How the money works

The frontend never decides or pays a result.

- `src/services/gameService.ts` is the only thing the UI talks to: `getSession`, `startRound`, `reportReveal`, `completeRound`, `cancelRound`.
- `startRound` returns the whole card **with its prize already decided**. Scratching only uncovers it, and the chest picked in the bonus only chooses where the server's prize is shown.
- **Demo mode** (`VITE_GAME_MODE=demo`, `npm run dev:demo`) uses `MockGameService` with `src/game/demoResultProvider.ts`: a weighted prize table that returns 96.00% (unit-tested), laid out as a card the same way the Game Engine API does for its scratch games. It is a stand-in for the server and must never be used for real money.
- **API mode** (`VITE_GAME_MODE=api`, used by `npm run dev` and production builds) uses `HttpGameService` against the Game Engine API's instant-game endpoints (`GET /api/wallet/balance`, `GET /api/play/info`, `POST /api/play`).
  - The game is `frog-fortune` in the API's catalogue (Instant engine, `Rng.Card: "FrogFortune"`, ProviderGameId 30). The API's `Domain/Cards/FrogFortuneCard.cs` lays out each card to pay exactly the prize its RNG drew, and returns `card: { grid, bonus: { multiplier, prize, decoys }, win }`.
  - Its prize table is the demo table with equal prizes merged (the 10× Dragonfly line and the 10× Royal Pond chest share one entry, and the card shows the Royal Pond 1 time in 9), so it also returns 96%.
  - **Provably fair** (shield button, or the Provably fair tab in Game info):
    - Before each card the game fetches the server's next seed hash (`GET /api/play/info`) and records it.
    - With `RotateSeedEvery: 1` the API returns each card's seed with the card (`serverSeed`). The tab then checks SHA-256(seed) against the card's hash in the browser and confirms the card used the hash published before it was bought.
    - It lists the last 20 finished cards of the visit, never a card that is still covered.
    - With a larger `RotateSeedEvery` a card shows "Not revealed yet" until its seed batch is used up.
  - The lobby launches the game with `?token=<jwt>`. The token is kept for the tab (`sessionStorage`) and taken out of the address bar.
  - The card prices come from the server's `Stakes`. The symbol prizes don't: `src/game/paytable.ts` and the server's `FrogFortuneCard.cs` have to be changed together.

## Game rules (configurable)

- `src/game/paytable.ts`: prizes (Chest 50×, Dragonfly 10×, Pink Lily 5×, Green Frog 2×), wild rules, bonus trigger and bonus prizes.
- `src/game/gameConfig.ts`: symbols, bet levels, reveal threshold (55%), timings and the frog's lines.
- Three of a symbol anywhere wins. The Rainbow Lily is wild for regular symbols, so one wild can complete two wins (both pay). Three Golden Frogs open Frog's Royal Pond (10×–100×).

## Autobet

The Auto button next to WIN opens the autobet panel (`src/components/AutoPlay/AutoPlayModal.tsx`).

- **Choices:** play 10, 25, 50, 100 cards or ∞, with optional early stops:
  - when one card wins at least an amount;
  - when the balance falls below an amount;
  - when the Royal Pond starts, so the player picks the chest.
- **Running:** autobet (`src/hooks/useAutoPlay.tsx`) buys a card, reveals it, lets it settle and buys the next. Pacing is in `GAME_CONFIG.autoplay`.
- **Controls while running:** PLAY becomes STOP, showing the cards left, and the bet is locked. Space also stops it.
- **Always stops:** on any error, or when the balance can't cover the next card.
- **Royal Pond:** on autobet a chest is picked and collected automatically. The prize was fixed before the card was bought, so it's the same whichever chest opens.
- **Results:** autobet only presses the same buttons a player would. Every result still comes from the game service.

## Game states

`IDLE → READY → PLAYING → REVEALING → (BONUS) → RESULT → GAME_OVER`, in `src/hooks/useGameState.ts`. A new card can only be bought in READY or GAME_OVER, with no request pending.

## Replacing the artwork and sounds

All assets are listed in `src/assets/index.ts`.

- **Frog:** one picture, `art/frog-king-hands.png`, served as `src/assets/characters/frog/frog-king.webp`. Its animations are overlays measured onto it in `FROG_ART`: eyelids that close inside eye-shaped masks (`eye-left-mask.png`, `eye-right-mask.png`), its own tongue (`tongue-reach.png`, made from the tongue in the original picture) shooting out to the right to catch a fly, a frown (`frown.webp`: the grin closed over with its own skin and a downturned mouth drawn on) that fades in when a card loses, and soft magnified copies of the picture that make its cheeks, throat and hands swell. A different picture needs those spots re-measured and new eye masks.
  - For the bonus dance the same picture is cut into a puppet (`FROG_RIG`). The pieces are `frog-body.webp` (with the skin behind the arms and feet painted in), `arm-left.png`, `arm-right.png`, `foot-left.png` and `foot-right.png`. The arms turn at the shoulders and the feet at the ankles.
  - It is made from the original `art/frog-king.png` in two steps. First `art/frog-king-smile.png` tucks the tongue behind the lip. Then the thumbs-up is replaced by a mirror image of the other arm, so both open hands rest on the belly.
- **Lobby thumbnail:** `public/thumbnail.png` (a copy of `art/thumbnail.png`, 848 × 1264). The build serves it at `/thumbnail.png`, which is the address the casino lobby's image row points at.
- **Logo:** `src/assets/brand/logo.webp`, made from `art/background.png` (trimmed to its edges, 800 px wide). It's sized by height in `.logo img` in `game.scss`.
- **Chest:** made from `art/chest.png`. There are three files in `src/assets/symbols`:
  - `chest.webp` is the scratch symbol.
  - `chest-lid.webp` and `chest-base.webp` are the bonus chest, cut where the lid meets the gold band so the lid can open.
  - The opening lid hinges at `transform-origin: 50% 51.6%` on `.chest__lid` in `game.scss`, which has to match where the lid was cut.
- **Pink Water Lily:** `src/assets/symbols/pink-lily.webp`, made from `art/flower.png`.
- **Golden Dragonfly:** `src/assets/symbols/dragonfly.webp`, made from `art/dragonfly.png`.
- **Green Frog:** `src/assets/symbols/green-frog.webp`, made from `art/greenfrog.png`.
- **Golden Frog:** `src/assets/symbols/golden-frog.webp`, made from `art/goldfrog.png`.
- **How the scratch symbols are framed** (chest, lily, dragonfly and both frogs):
  - Each picture has stray specks cleaned off and is centred in a square.
  - Each is sized so its farthest point is 0.46 of the square from the centre.
  - This keeps a winning symbol inside the pad's gold ring at the biggest point of its win pulse (110%, lifted 4%).
  - Frame any new symbol the same way. The pad also clips the symbol to the round window (`.pad__clip`) as a safety net.
- **Lily pads:** all painted in one glossy style. They have thickness, a lime-to-green surface, raised veins, a glossy edge and water droplets, all lit from the top left.
  - `backgrounds/lily-pad-tile.webp` is the scratch-card pad. Its window is centred and 67% of the tile wide, matching `.pad__window`, with a bevelled gold ring.
  - `characters/frog/lily-pad.webp` is the pad the frog sits on.
  - `backgrounds/pond.webp` is the pond background. It's `pond.svg` with its eight lily pads repainted in this style, in the same places, with the flowers, reeds and vignette laid back on top. Editing `pond.svg` alone doesn't change the game.
- **Other symbols and coin:** swap the files in `src/assets/symbols`.
- **Scratch covering:** painted in `src/components/ScratchCard/coverPainter.ts`; pass an image to use artwork instead.
- **Sounds:** synthesised by default (`src/audio/soundEngine.ts`). Put recordings in `public/sounds/` and list them in `SOUND_FILES`.
