# Custom Figures

[![English](https://img.shields.io/badge/Language-English-blue)](./CustomFigures_en.md) [![Русский](https://img.shields.io/badge/Язык-Русский-red)](./CustomFigures_ru.md)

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



---

## 2. Telekinetic

**Notation:** `T`. Telekinetic relocation: `T` + target-piece letter + source file + destination square.

**Editor price:** not assigned.



---

## 3. Beam

**Notation:** `V`; a Cannibal with inherited Beam uses `CnV`.

**Editor price:** not assigned.



---

## 4. Checker

**Notation:** `C`.

**Editor price:** not assigned.



---

## 5. Assassin

**Notation:** `A`.

**Editor price:** 8 pawns.



---

## 6. Guardian

**Notation:** `G`.

**Editor price:** 10 pawns.



---

## 7. Necromancer

**Notation:** `M`.

**Editor price:** 12 pawns.



---

## 8. Immortal Snail

**Notation:** `S`.

**Editor price:** 18 pawns.



---

## 9. Advanced Pawn

**Notation:** `!` prefix before the pawn move.

**Editor price:** 3 pawns.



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
