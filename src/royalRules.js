export function canCaptureRoyalTarget(board, square) {
  const target = board?.[square];
  return !target || (target.type !== 'k' && target.type !== 'c');
}
