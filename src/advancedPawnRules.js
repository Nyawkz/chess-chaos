export const ADVANCED_PAWN_PROMOTIONS = Object.freeze(['t', 'm', 's', 'a', 'g', 'z', 'i']);

export function promoteAdvancedPawn(piece, type) {
  if (!piece || piece.type !== 'u' || !ADVANCED_PAWN_PROMOTIONS.includes(type)) return null;
  const promoted = { ...piece, type };
  delete promoted.king;
  if (type === 's') promoted.king = true;
  return promoted;
}
