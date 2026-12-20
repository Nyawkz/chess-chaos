import { Chess } from 'chess.js';

const FILES = ['a', 'b', 'c', 'd', 'e'];
const DATA_URL = 'https://raw.githubusercontent.com/lichess-org/chess-openings/48a8c0e733facfdc9a3723fe882e51ec28014074/';
let bookPromise;

const positionKey = fen => String(fen || '').split(' ').slice(0, 4).join(' ');
const moveKey = move => move.from + move.to + (move.promotion || '');

export function loadOpeningBook() {
  if (!bookPromise) {
    bookPromise = (async () => {
      const files = await Promise.all(FILES.map(async letter => {
        const response = await fetch(DATA_URL + letter + '.tsv');
        if (!response.ok) throw new Error('Не удалось загрузить базу дебютов Lichess (' + letter + '.tsv)');
        return response.text();
      }));

      const nextMoves = new Map();
      const names = new Map();
      const nameDepth = new Map();
      let lineCount = 0;

      for (const source of files) {
        const rows = source.split(/\r?\n/);
        for (let row = 1; row < rows.length; row += 1) {
          const columns = rows[row].split('\t');
          if (columns.length < 3 || !columns[2]) continue;
          const eco = columns[0];
          const name = columns[1];
          const game = new Chess();
          try {
            game.loadPgn(columns.slice(2).join('\t'));
          } catch {
            continue;
          }

          const moves = game.history({ verbose: true });
          if (!moves.length) continue;
          lineCount += 1;

          for (let index = 0; index < moves.length; index += 1) {
            const move = moves[index];
            const before = positionKey(move.before);
            const after = positionKey(move.after);
            const uci = moveKey(move);
            if (!nextMoves.has(before)) nextMoves.set(before, new Set());
            nextMoves.get(before).add(uci);

            const depth = index + 1;
            if (!nameDepth.has(after) || depth >= nameDepth.get(after)) {
              names.set(after, { eco, name });
              nameDepth.set(after, depth);
            }
          }
        }
      }

      return {
        lineCount,
        isBookMove(fen, uci) {
          return nextMoves.get(positionKey(fen))?.has(uci) || false;
        },
        openingAt(fen) {
          return names.get(positionKey(fen)) || null;
        }
      };
    })().catch(error => {
      bookPromise = null;
      throw error;
    });
  }
  return bookPromise;
}
