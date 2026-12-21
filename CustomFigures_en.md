# Custom Figures

[![English](https://img.shields.io/badge/Language-English-blue?style=for-the-badge)](./CustomFigures_en.md) [![Русский](https://img.shields.io/badge/Язык-Русский-red?style=for-the-badge)](./CustomFigures_ru.md)

> Chess Chaos reference: movement, special actions, restrictions, Map Lab placement prices, and notation for every custom figure.

## Quick reference

| Figure | Notation | Editor price |
|---|---:|---:|
| King Cannibal | `Cn` + ability letter | Not assigned |
| Telekinetic | `T` | Not assigned |
| Beam | `V` | Not assigned |
| Checker | `C` | Not assigned |
| Assassin | `A` | 8 pawns |
| Guardian | `G` | 10 pawns |
| Necromancer | `M` | 12 pawns |
| Immortal Snail | `S` | 18 pawns |
| Advanced Pawn | `!` prefix | 3 pawns |

Prices are Map Lab placement prices measured in pawn-equivalents. “Not assigned” means the editor currently displays no price; it does not mean zero strategic value. AI evaluation values are a separate internal system.

---

## 1. King Cannibal

**Notation:** `Cn` + ability letter and coordinates. If no inherited ability is available, use `CnK`.

**Editor price:** not assigned.

- **Royal piece:** the King Cannibal replaces the ordinary king and counts as a king for check, checkmate, and royal-safety rules. It cannot be captured.
- **Base movement:** moves one square in any direction, like a king.
- **Cannibal capture:** it can consume a non-royal piece of either colour, including its own side's pieces. It cannot consume a king, another King Cannibal, or an Immortal Snail.
- **Ability inheritance:** after consuming a piece, it gains that piece's supported type/abilities. Supported inherited types are pawn, knight, bishop, rook, queen, Telekinetic, Beam, Checker, Assassin, Guardian, Necromancer, and Immortal Snail. Capturing a Checker or a piece already marked as a king also gives it the checker-king flag.
- **Inherited actions:** it can use the abilities it has acquired. Telekinesis, Beam, Assassin's double action, and Necromancer revival are selected through the Cannibal's action controls. Other inherited movement/passive abilities are applied to its move generation or protection rules.
- It can accumulate several abilities; eating another piece adds to its existing set rather than replacing it.

---

## 2. Telekinetic

**Notation:** `T`. Telekinetic relocation: `T` + target-piece letter + source file + destination square.

**Editor price:** not assigned.

- **Base movement:** moves one square in any direction, like a king.
- **Telekinesis:** instead of a normal move, select a non-royal piece within a 5×5 square area centred on the Telekinetic (up to two files and two ranks away), then select an empty destination square within that same area.
- The selected piece is relocated without capturing anything. The Telekinetic itself stays where it is.
- **Cooldown:** after use, that side's Telekinesis is unavailable for its next two turns.
- Telekinesis cannot be used while that side has a mandatory Checker capture.

---

## 3. Beam

**Notation:** `V`; a Cannibal with inherited Beam uses `CnV`.

**Editor price:** not assigned.

- **Movement:** moves like a rook — any number of empty squares horizontally or vertically.
- **Rage resource:** captures generate Rage, up to a maximum of 5.
- **Beam shot:** at 5 Rage, choose one of the four straight directions. The Beam destroys pieces along that entire line to the board edge.
- Kings, King Cannibals, and Immortal Snails survive the Beam. The Beam itself remains on its square.
- A shot is not available if the selected line has no valid target, contains one of the firing side's ordinary pieces, or would leave its own king in check.
- Firing spends 5 Rage. A mandatory Checker capture takes priority over firing.

---

## 4. Checker

**Notation:** `C`.

**Editor price:** not assigned.

- **Man movement:** one square diagonally forward into an empty square.
- **Captures:** jumps diagonally over an enemy piece to an empty landing square. Captures are allowed in all diagonal directions.
- **Mandatory capture:** if a capture is available, a regular move is not allowed.
- **Multiple capture:** after a capture, the Checker must continue capturing while another capture is available.
- **Promotion:** reaching the opposite back rank turns it into a flying dame.
- **Flying dame:** moves any number of empty squares diagonally and captures an enemy piece on a diagonal by landing on an available empty square beyond it. Multi-capture paths are supported.
- Kings, King Cannibals, and Immortal Snails cannot be captured by Checkers.

---

## 5. Assassin

**Notation:** `A`.

**Editor price:** 8 pawns.

- **Movement pattern alternates:** one move uses bishop-style diagonal movement; the next uses rook-style horizontal/vertical movement; then the pattern repeats.
- Each move can cover up to 3 squares in the selected direction. The path must be clear.
- **Double action:** spend 3 Rage to give the Assassin two consecutive moves in the same turn.
- The two moves are one undo unit: undoing the ability restores the position and Rage from before activation.
- The movement pattern advances after each Assassin move.

---

## 6. Guardian

**Notation:** `G`.

**Editor price:** 10 pawns.

- **Movement:** moves like a rook, any number of squares horizontally or vertically, while the path is clear.
- **Passive aura:** protects friendly pieces in the surrounding 3×3 area (the eight adjacent squares).
- If an enemy piece attempts to capture a protected friendly piece, both the attacker and the protected piece disappear. The Guardian remains on the board.
- The protection is passive; no activation or Rage is required.
- The Guardian's aura also works when the Guardian ability is inherited by a King Cannibal.

---

## 7. Necromancer

**Notation:** `M`.

**Editor price:** 12 pawns.

- **Movement:** moves like a queen — any number of squares horizontally, vertically, or diagonally while the path is clear.
- **Cannot capture:** the Necromancer cannot capture enemy pieces through an ordinary move.
- **Revival:** can bring back a friendly piece that was directly captured by the opponent. Choose the captured piece from the graveyard, then choose an empty square for it.
- Pieces removed by the Beam or by Guardian's mutual-destruction effect are not added to the resurrection list. A piece that was never captured by the opponent cannot be revived.
- **Cooldown:** after a revival, the side must wait four further own turns (five own turns between uses).
- A revived piece is temporary and disappears after five half-moves.

---

## 8. Immortal Snail

**Notation:** `S`.

**Editor price:** 18 pawns.

- **Movement:** one square in any direction, but only when its movement charge is ready.
- **Charge:** the Snail starts uncharged. It needs three of its own turns to charge; after moving, it must charge again for three own turns.
- **Consumption:** when it moves onto an enemy non-royal piece, it consumes that piece and occupies its square.
- It cannot consume friendly pieces, another Snail, a king, or a King Cannibal.
- **Immortality:** it cannot be captured by ordinary captures, Checker captures, or the Beam. It is also excluded from royal-target captures.

---

## 9. Advanced Pawn

**Notation:** `!` prefix before the pawn move.

**Editor price:** 3 pawns.

- **Movement and captures:** uses ordinary pawn movement rules: one square forward, an optional two-square first move, and diagonal captures only.
- It cannot capture kings, King Cannibals, or Immortal Snails.
- **Promotion:** on reaching the last rank, it can promote into one of the special pieces configured in the Promotion Filter: Telekinetic, Beam, Checker, Assassin, Guardian, Necromancer, Immortal Snail, or King Cannibal.
- It does not promote into ordinary chess pieces (queen, rook, bishop, or knight).
- The Promotion Filter can enable or disable each target separately. By default, King Cannibal promotion is disabled; the other listed special targets are enabled.
- When promoted into a Checker, it becomes a flying dame immediately.

---

## Notation key

| Piece | Letter |
|---|---:|
| King | `K` |
| Queen | `Q` |
| Rook | `R` |
| Bishop | `B` |
| Knight | `N` |
| Pawn | no prefix |
| Advanced Pawn | `!` prefix |
| Checker | `C` |
| Assassin | `A` |
| Guardian | `G` |
| Necromancer | `M` |
| Immortal Snail | `S` |
| Telekinetic | `T` |
| Beam | `V` |
| King Cannibal | `Cn` + ability letter |

### Special move notation

- **Telekinesis:** `T` + moved piece letter + source file + destination square. Cannibal telekinesis starts with `CnT`.
- **Beam:** `V` + line token. Cannibal Beam starts with `CnV`.
- **Assassin double action:** costs 3 Rage; the two resulting moves are recorded as ordinary Assassin moves (`A...`), or `CnA...` for a Cannibal.
- **Fusion:** `F<bishop-square>+<rook-square>=<queen-square>`.
- **Move numbering:** PGN is copied as one line, pairing White and Black moves: `1. d4 e5 2. Kd2`.

> Chess Chaos uses compact custom notation. It is PGN-like, but special actions and some Cannibal moves are game-specific rather than standard SAN/PGN tokens.
