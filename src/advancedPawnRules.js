export const ADVANCED_PAWN_PROMOTIONS = Object.freeze(['t','m','s','a','g','z','i','c']);
export const STANDARD_PAWN_PROMOTIONS = Object.freeze(['q','r','b','n','k']);
export const DEFAULT_PROMOTION_FILTER = Object.freeze({p:Object.freeze({q:true,r:true,b:true,n:true,k:false}),u:Object.freeze({t:true,m:true,s:true,a:true,g:true,z:true,i:true,c:false})});
export function promotionChoices(pieceType,filter={}) { const choices=pieceType==='u'?ADVANCED_PAWN_PROMOTIONS:STANDARD_PAWN_PROMOTIONS; const configured=filter?.[pieceType]; return choices.filter(type=>configured&&Object.hasOwn(configured,type)?configured[type]===true:DEFAULT_PROMOTION_FILTER[pieceType]?.[type]===true); }
export function promoteAdvancedPawn(piece,type) { if(!piece||piece.type!=='u'||!ADVANCED_PAWN_PROMOTIONS.includes(type))return null; const promoted={...piece,type}; delete promoted.king; if(type==='s')promoted.king=true; return promoted; }
