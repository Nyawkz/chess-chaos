export function formatPgnLine(moves = [], result = '*') {
  const plies = Array.isArray(moves) ? moves : [];
  if (!plies.length) return '';
  const body = Array.from({ length: Math.ceil(plies.length / 2) }, (_, index) => {
    const white = String(plies[index * 2] ?? '').trim();
    const black = String(plies[index * 2 + 1] ?? '').trim();
    return `${index + 1}. ${white}${black ? ` ${black}` : ''}`;
  }).join(' ');
  const ending = ['1-0', '0-1', '0-0', '1/2-1/2', '*'].includes(result) ? result : '*';
  return `${body} ${ending}`;
}
