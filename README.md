# Chess Chaos

### 0.1.24

- Added a draughts checker to custom maps, using `icons/checker.png`; it is valued at one pawn.
- Russian draughts rules: men move diagonally forward, capture in all four diagonal directions, captures are compulsory, capture chains are resolved in one move, and promotion creates a flying king.
- Checker captures can give check by threatening to jump over a king; check and mate/stalemate detection include checkers.
- Added checker map import/export validation and promoted-checker persistence.

### 0.1.21

- Added map-editor mirroring modes: off, 1/2 (rank reflection with opposite color), and 1/4 (additional file reflection preserving color).
- Mirrored piece placement and removal stay synchronized; holes are skipped and mirrored royal pieces preserve one-king-per-color rules.


### 0.1.20

- Hide telekinetic range markers while editing a map; they are shown only during a live test game.
- Telekinesis cannot select or move a Cannibal King, including in Chaos AI move generation and no-legal-move detection.


Chess Chaos is an open-source chess playground with local games, AI opponents, custom board editing, post-game analysis, and experimental online multiplayer.

**Live app:** https://nyawkz.github.io/chess-chaos/  
## Features

- Play against the built-in Chaos AI or Stockfish.
- Local two-player games on one device.
- Create and save custom chess maps.
- Review games and analyze moves with Stockfish.
- Online matchmaking with bullet, blitz, and rapid time controls.
- Custom online rooms, spectator mode, and player chat.
- Guest play (Anon) and registered profiles with separate ratings per time control.
- Progressive Web App with service-worker updates.

Online multiplayer requires an internet connection and the current app version. Some online features are experimental; custom online boards currently use standard 8×8 chess rules.

## Development

Requirements: Node.js 22+ and npm.

```bash
npm ci
npm run dev
```

Build and test:

```bash
npm test
npm run build
npm run preview
```

GitHub Actions uses `npm ci`, runs the test suite and dependency audit, builds the static site, and deploys it to GitHub Pages. Keep `package-lock.json` committed and in sync with `package.json`.

## Configuration

The browser uses only the Supabase project URL and **publishable** key:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

These values are public by design. Database access must be protected by Row Level Security (RLS), restrictive grants, and server-side validation.

Never add any of the following to the repository, frontend bundle, issues, or logs:

- Supabase `service_role` / secret keys
- Database passwords or connection strings
- OAuth client secrets
- Private signing keys, access tokens, or personal credentials

Supabase Edge Functions may read privileged credentials from their server-side environment. Do not copy those values into source files. See [SECURITY.md](SECURITY.md).

## Third-party licenses

The project source is licensed under MIT. Third-party components retain their own licenses: the Stockfish npm engine is GPL-3.0, Fairy-Stockfish is distributed under GPL-3.0, and the Lichess opening book data used by the app is CC0. Their license and attribution files are included or fetched into the production artifact by the build workflow where applicable.

## Version and audit log

### 0.1.20
- Board width and height inputs now keep the exact in-progress value while typing; values are clamped to 4–16 and applied only after Enter.
- Added shared tested board-dimension normalization and synchronized `package.json` / `package-lock.json`.


Versions follow Semantic Versioning where practical. The authoritative app version is `package.json`; Vite generates `version.json` from it during the build.

### 0.1.16

- Repair legacy custom maps whose starting orientation was inverted, including maps where the king was replaced by the Cannibal King or some starting pieces were removed; holes are flipped with the board.
- Make telekinesis an automatic alternate move: eligible pieces are marked in blue whenever the ability is ready, then can be relocated to an empty square in the same 5×5 area without a separate toggle button.
- Include telekinetic relocation when determining whether a custom game has ended.
- Keep custom-piece movement animation aligned to the actual board grid.

## 0.1.11 — 2026-12-20

**Fixed**
- The header action remains visible in installed PWA mode; in standalone mode it checks for a waiting service-worker update.
- Navigation now uses a network-first strategy with a cached HTML fallback, preventing stale entry documents from pointing to assets that are no longer deployed.

## 0.1.10 — 2026-12-20

**Fixed**
- PWA updates now precache the built JavaScript chunks and CSS before a new service worker activates. A failed precache leaves the previous worker active.
- App reload is de-duplicated when the service worker takes control.
- Matchmaking rechecks the installed build immediately before starting an online action.
- The versioned matchmaking RPC requires a client version and rejects clients below the server-configured minimum. The legacy RPC remains as a rejecting stub that returns `UPDATE_REQUIRED` to older clients.

**Changed**
- Service-worker precache assets are generated from the Vite build output.
- `package.json` and `package-lock.json` are synchronized at version 0.1.10.

## 0.1.6 — 2026-12-20

**Added**
- A two-step online flow: select Online as a game mode, continue, choose one of four online sections, then open it.
- A dedicated online section picker for Random, Custom, Spectate, and Tournaments.
- Grouped time-control choices with a heading and three options per category.
- MIT license and this project README with a version/audit history.

**Changed**
- Rapid controls now include 10+10 instead of 10+1.
- Online section navigation now has a clear return path to the section picker.
- Version metadata and lockfile updated together.
- Supabase matchmaking and custom-room RPCs now accept the 10+10 rapid control.

**Security review**
- Reviewed tracked source, workflow, Supabase Edge Functions, migrations, and environment example for common secret patterns.
- Confirmed the frontend contains a Supabase publishable key only; no service-role key value, database password, OAuth client secret, or private-key block was found in the reviewed tracked files.
- Confirmed `.env` and `.env.*` are ignored, with `.env.example` explicitly allowed.
- Confirmed the Edge Function references `SUPABASE_SERVICE_ROLE_KEY` through server-side `Deno.env`; the value itself is not committed.
- This is a source-tree review, not a guarantee about every historical Git object or external Supabase/GitHub setting. Rotate any credential immediately if it was ever committed.

### 0.1.5 — 2026-12-20

- Initial online multiplayer release: random matchmaking, custom rooms, spectators, chat, guest sessions, and Elo ratings.
- Added server-side move validation and online version gating.
- Added profile/avatar storage policies and matchmaking protections.


## Changelog

### 0.1.19
- Added Beam (8 pawns): rook movement without castling and a Rage-powered line blast.
- Captures charge the shared Rage meter; at 5 points a Beam can destroy every non-king piece on a chosen rank/file ray, including friendly pieces.
- Added the two-stage diagonal-corner / rook-line targeting UI, blue/red side colors, and Beam-aware Chaos AI evaluation and firing.
- Beam pieces and inherited Beam abilities are supported in custom maps; added rule tests.


### 0.1.18

- Restored custom-game rewind and replay controls, including one-ply back/forward navigation and turn undo.
- Separated the telekinetic's normal 3×3 king-like movement from its 5×5 telekinesis range.
- Friendly pieces in telekinetic range are selected directly for repositioning; the eat/telekinesis choice is reserved for enemy pieces.
- Telekinetically moved pawns now prompt for promotion; the player can choose queen, rook, bishop, or knight.

### 0.1.17

- Telekinetic pieces use a 3×3 normal-movement zone and a 5×5 telekinesis zone.
- Selecting an enemy target opens a contextual choice between telekinesis and a normal capture, when legal.
- Telekinesis can move its own source piece, but cannot move another telekinetic; it can move friendly or enemy pieces.
- Telekinesis starts discharged and recharges over two of that side's turns.
- Chaos AI now considers cannibal self-captures and telekinetic repositioning in its move search.

### 0.1.16

- Corrected special-piece move handling and restored the custom-map interaction flow.

### 0.1.15

- Corrected default custom-map orientation and normalized legacy reversed starting maps.
- Added editable holes that block ordinary movement and sliding paths; knights can jump over them but cannot land on them.
- Reworked telekinesis with blue source markers, empty-square destinations, no captures, and two-turn cooldown.
- Restored animated movement in custom-map games.

### 0.1.22

- Unified pawn movement and attack geometry across custom games and the map editor; added regression tests for 12×8 and multi-letter-file boards.
- Added a visible beam discharge ray and impact pulse in custom games and map-editor test mode. The beam source remains on its square; all non-royal pieces on the ray are removed according to the Beam rules.
- Bounded Chaos AI search by time, node count, and branching factor, with a legal fallback move to prevent a stalled turn when the search budget is exhausted.
- Added per-game opponent move-pattern memory, adaptive pressure against repeatedly used piece types, and randomized tie-breaking so equivalent positions do not always produce the same reply.

### 0.1.23

- Added premove queuing while the computer is thinking in classic and custom-map games. The queued move is checked against the actual resulting position and is played automatically only if legal; pawn premoves promote to a queen by default.
- Added visible source/destination markers and a queued-move indicator.
- Restart actions in classic games and custom-map games now open an explicit confirmation dialog before clearing the current game and move history.
