export function formatPgnLine(moves = []) {
  const plies = Array.isArray(moves) ? moves : [];
  return Array.from({ length: Math.ceil(plies.length / 2) }, (_, index) => {
    const white = String(plies[index * 2] ?? '').trim();
    const black = String(plies[index * 2 + 1] ?? '').trim();
    return `${index + 1}. ${white}${black ? ` ${black}` : ''}`;
  }).join(' ');
}
