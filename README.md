# Chess Chaos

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

Versions follow Semantic Versioning where practical. The authoritative app version is `package.json`; Vite generates `version.json` from it during the build.

### 0.1.14 — 2026-12-21

**Fixed**
- Synchronize custom-game board orientation with the selected player color, including when launching a saved custom map.
- Added a RANDOM side option for games against the bot. The side is selected once when the game starts and the board is oriented to match.

### 0.1.13 — 2026-12-21

**Added**
- Added the Cannibal King (16 pawns): it replaces the standard king, can capture friendly or enemy non-king pieces, and permanently inherits their movement abilities.
- Added the Telekinetic (10 pawns): it moves one square like a king and can teleport a non-king piece to an empty square within its 5×5 area once every two of its owner's turns.
- Added both supplied piece textures to the custom map editor and saved-map format.

**Rules**
- A side cannot place both a standard king and a Cannibal King.
- Cannibal King movement abilities stack after captures; capturing a Telekinetic also grants the telekinesis ability.
- Telekinesis cannot move either king, and the move is rejected if it leaves the user's own king in check.
- Chaos AI is used for custom maps containing special pieces because Stockfish's standard chess position format cannot represent them.

### 0.1.12 — 2026-12-20

**Fixed**
- Random matchmaking now retries server-side while a player is queued instead of only polling queue status.
- The first 15 seconds prioritize opponents within 150 ELO; after that, matchmaking expands to the closest available rating for the same speed and time control.
- Either player's 15-second wait can trigger the expanded search, so an older queue entry can be matched as soon as another player arrives.
- The server serializes each player's queue requests and validates the client version before matching.

### 0.1.8 — 2026-12-20

**Fixed**
- Completed localization of the online section picker, including Random and Custom cards and the All Sections navigation.
- Added translations for tournament content and custom-match filters in English, Spanish, French, and Chinese.
- Enabled translation of native select option labels, which were previously excluded from the translation observer.

### 0.1.7 — 2026-12-20

**Added**
- Owner-only administration bound to the verified Supabase Auth UUID.
- TOTP enrollment with a QR code, server-side owner checks, and a 60-second step-up verification window.
- Admin actions for GM/IM titles, account bans/unbans, player lookup, and audit history.
- Server-side ban checks in matchmaking, custom-room entry, and online move handling.

**Security**
- Administrative tables are protected by RLS and have no direct `anon` or `authenticated` table grants; privileged access is server-side only.
- The TOTP seed is generated by Supabase Auth during enrollment and is displayed in the owner panel, never embedded in source or sent through chat.
- A valid AAL2 session and a TOTP authentication timestamp no older than 60 seconds are required for administrative operations.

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

### 0.1.15

- Corrected default custom-map orientation and normalized legacy reversed starting maps.
- Added editable holes that block ordinary movement and sliding paths; knights can jump over them but cannot land on them.
- Reworked telekinesis with blue source markers, empty-square destinations, no captures, and two-turn cooldown.
- Restored animated movement in custom-map games.
