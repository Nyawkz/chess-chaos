# Custom Figures / Кастомные фигуры

> **Chess Chaos — reference / Справочник**
>
> This document describes the custom pieces currently implemented in the game: their movement, special actions, restrictions, editor prices, and notation.
>
> В документе описаны кастомные фигуры, реализованные в игре: перемещение, специальные действия, ограничения, стоимость в редакторе и обозначения в нотации.

## Quick reference / Краткая таблица

| Figure / Фигура | Notation / Нотация | Editor price / Цена в редакторе |
|---|---:|---:|
| King Cannibal / Король-каннибал | `Cn` + ability letter / буква способности | Not assigned / Не назначена |
| Telekinetic / Телекинетик | `T` | Not assigned / Не назначена |
| Beam / Луч | `V` | Not assigned / Не назначена |
| Checker / Шашка | `C` | Not assigned / Не назначена |
| Assassin / Ассасин | `A` | 8 pawns / 8 пешек |
| Guardian / Страж | `G` | 10 pawns / 10 пешек |
| Necromancer / Некромант | `M` | 12 pawns / 12 пешек |
| Immortal Snail / Бессмертная улитка | `S` | 18 pawns / 18 пешек |
| Advanced Pawn / Улучшенная пешка | `!` prefix / префикс | 3 pawns / 3 пешки |

**Price note / Примечание о цене:** prices above are the placement prices displayed by Map Lab, measured in pawn-equivalents. “Not assigned” means the editor currently does not display a price for that piece; it does not mean that the piece has a zero strategic value. The AI evaluation values are a separate internal system and are not editor prices.

**О ценах:** указанные значения — стоимость размещения в Map Lab, выраженная в пешках. «Не назначена» означает, что редактор сейчас не показывает цену этой фигуры; это не означает нулевую игровую ценность. Внутренние оценки ИИ — отдельная система, не являющаяся ценой редактора.

---

## 1. King Cannibal / Король-каннибал

**Notation / Нотация:** `Cn` followed by an ability letter and move coordinates / `Cn`, затем буква способности и координаты хода. If no inherited ability is available, the notation uses `CnK`. / Если подходящей унаследованной способности нет, используется `CnK`.

**Editor price / Цена:** not assigned / не назначена.

### English

- **Royal piece:** the King Cannibal replaces the ordinary king and counts as a king for check, checkmate, and royal-safety rules. It cannot be captured.
- **Base movement:** moves one square in any direction, like a king.
- **Cannibal capture:** it can consume a non-royal piece of either colour, including its own side's pieces. It cannot consume a king, another King Cannibal, or an Immortal Snail.
- **Ability inheritance:** after consuming a piece, it gains that piece's supported type/abilities. Supported inherited types are pawn, knight, bishop, rook, queen, Telekinetic, Beam, Checker, Assassin, Guardian, Necromancer, and Immortal Snail. Capturing a Checker or a piece already marked as a king also gives it the checker-king flag.
- **Inherited actions:** it can use the abilities it has acquired. Telekinesis, Beam, Assassin's double action, and Necromancer revival are selected through the Cannibal's action controls. Other inherited movement/passive abilities are applied to its move generation or protection rules.
- It can accumulate several abilities; eating another piece adds to its existing set rather than replacing it.

### Русский

- **Королевская фигура:** Король-каннибал заменяет обычного короля и считается королём для правил шаха, мата и безопасности короля. Его нельзя съесть.
- **Базовое движение:** на одну клетку в любом направлении, как обычный король.
- **Поглощение:** может съесть некоролевскую фигуру любого цвета, в том числе свою. Не может поглотить короля, другого Короля-каннибала или Бессмертную улитку.
- **Наследование способностей:** после поглощения получает поддерживаемый тип/способности съеденной фигуры. Поддерживаются пешка, конь, слон, ладья, ферзь, Телекинетик, Луч, Шашка, Ассасин, Страж, Некромант и Бессмертная улитка. Поглощение Шашки или фигуры с признаком короля также даёт признак дамки.
- **Унаследованные действия:** Каннибал может использовать полученные способности. Телекинез, Луч, двойное действие Ассасина и воскрешение Некроманта выбираются через меню действий Каннибала. Остальные унаследованные способы движения и пассивные эффекты учитываются при расчёте ходов и защитных правил.
- Способности накапливаются: новая фигура дополняет уже полученный набор, а не заменяет его.

**Notation examples / Примеры нотации:** `CnKc4` — базовый ход Каннибала; `CnNc4` — ход с обозначением унаследованного коня; `CnTc4` — ход с обозначением Телекинетика. The ability letter in a Cannibal move is selected from its stored ability list. / Буква способности в записи хода выбирается из сохранённого списка способностей Каннибала.

---

## 2. Telekinetic / Телекинетик

**Notation / Нотация:** `T`. A telekinetic relocation is written as `T` + target-piece letter + source file + destination square. / Телеперемещение записывается как `T` + буква выбранной фигуры + вертикаль исходной клетки + клетка назначения.

**Editor price / Цена:** not assigned / не назначена.

### English

- **Base movement:** moves one square in any direction, like a king.
- **Telekinesis:** instead of a normal move, select a non-royal piece within a 5×5 square area centred on the Telekinetic (up to two files and two ranks away), then select an empty destination square within that same area.
- The selected piece is relocated without capturing anything. The Telekinetic itself stays where it is.
- **Cooldown:** after use, that side's Telekinesis is unavailable for its next two turns.
- Telekinesis cannot be used while that side has a mandatory Checker capture.

### Русский

- **Базовое движение:** на одну клетку в любом направлении, как король.
- **Телекинез:** вместо обычного хода выбери некоролевскую фигуру в квадратной зоне 5×5 вокруг Телекинетика (не дальше двух вертикалей и двух горизонталей), затем выбери свободную клетку в той же зоне.
- Выбранная фигура перемещается без взятия. Сам Телекинетик остаётся на месте.
- **Перезарядка:** после применения телекинез недоступен этой стороне в течение следующих двух её ходов.
- Телекинез нельзя использовать, пока у стороны есть обязательное взятие Шашкой.

**Notation example / Пример нотации:** `TNb4` — телекинетическое перемещение коня с вертикали b на b4 (the exact source/destination are encoded by the move record). / телекинетическое перемещение коня; точные исходная и конечная клетки записываются в соответствии с ходом.

---

## 3. Beam / Луч

**Notation / Нотация:** `V`; firing uses `V` plus the fired rank/file segment. A Cannibal firing its inherited Beam uses `CnV`. / `V`; выстрел дополняется обозначением линии. Каннибал с унаследованным Лучом использует `CnV`.

**Editor price / Цена:** not assigned / не назначена.

### English

- **Movement:** moves like a rook — any number of empty squares horizontally or vertically.
- **Rage resource:** captures generate Rage, up to a maximum of 5.
- **Beam shot:** at 5 Rage, choose one of the four straight directions. The Beam destroys pieces along that entire line to the board edge.
- Kings, King Cannibals, and Immortal Snails survive the Beam. The Beam itself remains on its square.
- A shot is not available if the selected line has no valid target, contains one of the firing side's ordinary pieces, or would leave its own king in check.
- Firing spends 5 Rage. A mandatory Checker capture takes priority over firing.

### Русский

- **Движение:** как у ладьи — на любое количество свободных клеток по горизонтали или вертикали.
- **Ресурс Ярости:** взятия накапливают Ярость, максимум — 5.
- **Выстрел:** при 5 единицах Ярости выбери одно из четырёх прямых направлений. Луч уничтожает фигуры на всей линии до края доски.
- Короли, Короли-каннибалы и Бессмертные улитки переживают выстрел. Сам Луч остаётся на своей клетке.
- Выстрел недоступен, если на выбранной линии нет подходящей цели, на линии стоит обычная фигура своей стороны или выстрел оставит собственного короля под шахом.
- Выстрел расходует 5 Ярости. Обязательное взятие Шашкой имеет приоритет над выстрелом.

**Notation example / Пример нотации:** `Vs1` — выстрел по горизонтальной линии, `Vsa` — выстрел по вертикальной линии (the exact line token depends on board dimensions). / конкретный токен линии зависит от размеров доски.

---

## 4. Checker / Шашка

**Notation / Нотация:** `C`.

**Editor price / Цена:** not assigned / не назначена.

### English

- **Man movement:** one square diagonally forward into an empty square.
- **Captures:** jumps diagonally over an enemy piece to an empty landing square. Captures are allowed in all diagonal directions.
- **Mandatory capture:** if a capture is available, a regular move is not allowed.
- **Multiple capture:** after a capture, the Checker must continue capturing while another capture is available.
- **Promotion:** reaching the opposite back rank turns it into a flying dame.
- **Flying dame:** moves any number of empty squares diagonally and captures an enemy piece on a diagonal by landing on an available empty square beyond it. Multi-capture paths are supported.
- Kings, King Cannibals, and Immortal Snails cannot be captured by Checkers.

### Русский

- **Ход простой шашки:** на одну клетку по диагонали вперёд, на свободное поле.
- **Взятие:** перепрыгивает через вражескую фигуру по диагонали и приземляется на свободную клетку. Бить можно во всех диагональных направлениях.
- **Обязательное взятие:** если доступно взятие, обычный ход запрещён.
- **Серия взятий:** после взятия Шашка продолжает бить, пока доступно следующее взятие.
- **Превращение:** при достижении последней горизонтали становится дамкой.
- **Дамка:** ходит на любое количество свободных клеток по диагонали и бьёт вражескую фигуру, приземляясь на одну из свободных клеток за ней. Поддерживаются серии взятий.
- Шашки не могут съесть королей, Королей-каннибалов и Бессмертных улиток.

**Notation example / Пример нотации:** `Cc5` — ход Шашки на c5.

---

## 5. Assassin / Ассасин

**Notation / Нотация:** `A`.

**Editor price / Цена:** 8 pawns / 8 пешек.

### English

- **Movement pattern alternates:** one move uses bishop-style diagonal movement; the next uses rook-style horizontal/vertical movement; then the pattern repeats.
- Each move can cover up to 3 squares in the selected direction. The path must be clear.
- **Double action:** spend 3 Rage to give the Assassin two consecutive moves in the same turn.
- The two moves are one undo unit: undoing the ability restores the position and Rage from before activation.
- The movement pattern advances after each Assassin move.

### Русский

- **Чередование движения:** один ход — по диагонали, как слон; следующий — по горизонтали или вертикали, как ладья; затем цикл повторяется.
- За один ход можно пройти до 3 клеток в выбранном направлении. Путь должен быть свободен.
- **Двойное действие:** потрать 3 Ярости, чтобы Ассасин сделал два последовательных хода за один ход стороны.
- Два перемещения считаются одним действием для отмены: отмена возвращает позицию и Ярость к состоянию до активации.
- Режим движения переключается после каждого перемещения Ассасина.

**Notation example / Пример нотации:** `Ad4` — ход Ассасина на d4.

---

## 6. Guardian / Страж

**Notation / Нотация:** `G`.

**Editor price / Цена:** 10 pawns / 10 пешек.

### English

- **Movement:** moves like a rook, any number of squares horizontally or vertically, while the path is clear.
- **Passive aura:** protects friendly pieces in the surrounding 3×3 area (the eight adjacent squares).
- If an enemy piece attempts to capture a protected friendly piece, both the attacker and the protected piece disappear. The Guardian remains on the board.
- The protection is passive; no activation or Rage is required.
- The Guardian's aura also works when the Guardian ability is inherited by a King Cannibal.

### Русский

- **Движение:** как у ладьи — на любое количество клеток по горизонтали или вертикали при свободном пути.
- **Пассивная аура:** защищает союзные фигуры в зоне 3×3 вокруг Стража (восемь соседних клеток).
- Если вражеская фигура пытается съесть защищённую союзную фигуру, уничтожаются и атакующий, и защищённая фигура. Страж остаётся на доске.
- Защита пассивная: активация и Ярость не требуются.
- Аура работает и у Короля-каннибала, если он унаследовал способность Стража.

**Notation example / Пример нотации:** `Gd4` — ход Стража на d4.

---

## 7. Necromancer / Некромант

**Notation / Нотация:** `M`.

**Editor price / Цена:** 12 pawns / 12 пешек.

### English

- **Movement:** moves like a queen — any number of squares horizontally, vertically, or diagonally while the path is clear.
- **Cannot capture:** the Necromancer cannot capture enemy pieces through an ordinary move.
- **Revival:** can bring back a friendly piece that was directly captured by the opponent. Choose the captured piece from the graveyard, then choose an empty square for it.
- Pieces removed by the Beam or by Guardian's mutual-destruction effect are not added to the resurrection list. A piece that was never captured by the opponent cannot be revived.
- **Cooldown:** after a revival, the side must wait four further own turns (five own turns between uses).
- A revived piece is temporary and disappears after five half-moves.

### Русский

- **Движение:** как у ферзя — на любое количество клеток по горизонтали, вертикали или диагонали при свободном пути.
- **Не берёт фигуры:** Некромант не может захватывать вражеские фигуры обычным ходом.
- **Воскрешение:** может вернуть союзную фигуру, которую напрямую съел противник. Выбери погибшую фигуру из кладбища, затем укажи свободную клетку.
- Фигуры, уничтоженные Лучом или взаимным уничтожением при срабатывании Стража, не попадают в список воскрешения. Фигуру, которую противник не съедал, воскресить нельзя.
- **Перезарядка:** после воскрешения нужно пропустить ещё четыре собственных хода (между применениями проходит пять собственных ходов).
- Воскрешённая фигура временная и исчезает через пять полуходов.

**Notation example / Пример нотации:** `Md4` — ход Некроманта на d4. Revival is recorded as a revival action in the move list. / Воскрешение записывается в списке ходов как отдельное действие воскрешения.

---

## 8. Immortal Snail / Бессмертная улитка

**Notation / Нотация:** `S`.

**Editor price / Цена:** 18 pawns / 18 пешек.

### English

- **Movement:** one square in any direction, but only when its movement charge is ready.
- **Charge:** the Snail starts uncharged. It needs three of its own turns to charge; after moving, it must charge again for three own turns.
- **Consumption:** when it moves onto an enemy non-royal piece, it consumes that piece and occupies its square.
- It cannot consume friendly pieces, another Snail, a king, or a King Cannibal.
- **Immortality:** it cannot be captured by ordinary captures, Checker captures, or the Beam. It is also excluded from royal-target captures.

### Русский

- **Движение:** на одну клетку в любом направлении, но только когда заряд готов.
- **Заряд:** Улитка начинает разряженной. Для первого хода ей нужны три собственных хода; после перемещения она снова заряжается в течение трёх собственных ходов.
- **Поглощение:** при перемещении на клетку с вражеской некоролевской фигурой Улитка съедает её и занимает её клетку.
- Не может поглощать союзные фигуры, другую Улитку, короля или Короля-каннибала.
- **Бессмертие:** её нельзя съесть обычным взятием, шашечным взятием или уничтожить Лучом. Она также исключена из взятий королевских целей.

**Notation example / Пример нотации:** `Sd4` — ход Улитки на d4.

---

## 9. Advanced Pawn / Улучшенная пешка

**Notation / Нотация:** `!` prefix before the pawn move / префикс `!` перед ходом пешки.

**Editor price / Цена:** 3 pawns / 3 пешки.

### English

- **Movement and captures:** uses ordinary pawn movement rules: one square forward, an optional two-square first move, and diagonal captures only.
- It cannot capture kings, King Cannibals, or Immortal Snails.
- **Promotion:** on reaching the last rank, it can promote into one of the special pieces configured in the Promotion Filter: Telekinetic, Beam, Checker, Assassin, Guardian, Necromancer, Immortal Snail, or King Cannibal.
- It does not promote into ordinary chess pieces (queen, rook, bishop, or knight).
- The Promotion Filter can enable or disable each target separately. By default, King Cannibal promotion is disabled; the other listed special targets are enabled.
- When promoted into a Checker, it becomes a flying dame immediately.

### Русский

- **Движение и взятие:** использует обычные правила пешки: на одну клетку вперёд, при первом ходе возможен шаг на две клетки, взятие — только по диагонали.
- Не может съесть королей, Королей-каннибалов и Бессмертных улиток.
- **Превращение:** при достижении последней горизонтали превращается в одну из специальных фигур, разрешённых в «Фильтре превращений»: Телекинетика, Луч, Шашку, Ассасина, Стража, Некроманта, Бессмертную улитку или Короля-каннибала.
- Не превращается в обычные шахматные фигуры (ферзя, ладью, слона или коня).
- «Фильтр превращений» позволяет отдельно разрешать и запрещать каждую цель. По умолчанию превращение в Короля-каннибала запрещено, остальные перечисленные специальные фигуры разрешены.
- При превращении в Шашку пешка сразу становится дамкой.

**Notation examples / Примеры нотации:**
- `!d4` — quiet move / тихий ход.
- `!exd5` — capture from the e-file / взятие с вертикали e.
- `!d8=C` — promotion to Checker / превращение в Шашку.

---

## Notation key / Ключ нотации

| Piece / Фигура | Letter / Буква |
|---|---:|
| King / Король | `K` |
| Queen / Ферзь | `Q` |
| Rook / Ладья | `R` |
| Bishop / Слон | `B` |
| Knight / Конь | `N` |
| Pawn / Пешка | no prefix / без буквы |
| Advanced Pawn / Улучшенная пешка | `!` prefix / префикс `!` |
| Checker / Шашка | `C` |
| Assassin / Ассасин | `A` |
| Guardian / Страж | `G` |
| Necromancer / Некромант | `M` |
| Immortal Snail / Бессмертная улитка | `S` |
| Telekinetic / Телекинетик | `T` |
| Beam / Луч | `V` |
| King Cannibal / Король-каннибал | `Cn` + ability letter / `Cn` + буква способности |

### Special move notation / Обозначения специальных действий

- **Telekinesis / Телекинез:** `T` + moved piece letter + source file + destination square. Cannibal telekinesis starts with `CnT`.
- **Beam / Луч:** `V` + line token. Cannibal Beam starts with `CnV`.
- **Assassin double action / Двойное действие Ассасина:** costs 3 Rage; the two resulting moves are recorded as ordinary Assassin moves (`A...`), or `CnA...` for a Cannibal.
- **Fusion / Слияние:** `F<bishop-square>+<rook-square>=<queen-square>`.
- **Move numbering / Нумерация ходов:** PGN is copied as one line, pairing White and Black moves: `1. d4 e5 2. Kd2`.

> **Notation note / Примечание:** Chess Chaos uses a compact custom notation. It is PGN-like, but special actions and some Cannibal moves are game-specific rather than standard SAN/PGN tokens.
