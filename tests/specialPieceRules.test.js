import test from 'node:test';
import assert from 'node:assert/strict';
import { specialPieceMoves, assassinMoves, inheritCannibalAbilities, recordOpponentCaptures, guardianAt, guardianCapture, expireRevivedPieces, revivePiece } from '../src/specialPieceRules.js';

test('Assassin alternates bishop and rook movement with a three-square limit',()=>{
 const board={d4:{color:'w',type:'a'}};
 assert.deepEqual(specialPieceMoves(board,'d4',8,8,[],'b').sort(),['a1','a7','b2','b6','c3','c5','e3','e5','f2','f6','g1','g7'].sort());
 assert.deepEqual(specialPieceMoves(board,'d4',8,8,[],'r').sort(),['a4','b4','c4','e4','f4','g4','d1','d2','d3','d5','d6','d7'].sort());
});

test('Guardian aura is a 3x3 friendly zone and annihilates an enemy attacker and victim',()=>{
 const board={d4:{color:'w',type:'g'},e4:{color:'w',type:'n'},e5:{color:'b',type:'r'}};
 assert.equal(guardianAt(board,'e4','w',8),true);
 assert.equal(guardianAt(board,'d4','w',8),false);
 const result=guardianCapture(board,'e5','e4',8);
 assert.equal(result.annihilated,true);
 assert.deepEqual(Object.keys(result.board),['d4']);
});

test('Necromancer moves as a non-capturing queen',()=>{
 const board={d4:{color:'w',type:'z'},d6:{color:'b',type:'p'}};
 const moves=specialPieceMoves(board,'d4',8,8);
 assert.ok(moves.includes('d5'));
 assert.ok(!moves.includes('d6'));
});

test('Snail captures enemy non-royal pieces only and respects its charge cooldown',()=>{
 const board={d4:{color:'w',type:'i'},e5:{color:'b',type:'p'},c4:{color:'w',type:'p'},e3:{color:'b',type:'k'},d5:{color:'b',type:'c'}};
 const moves=specialPieceMoves(board,'d4',8,8);
 assert.ok(moves.includes('e5'));
 assert.ok(!moves.includes('c4'));
 assert.ok(!moves.includes('e3'));
 assert.ok(!moves.includes('d5'));
 assert.deepEqual(specialPieceMoves(board,'d4',8,8,[],'b',false),[]);
 const protectedTarget={d4:{color:'w',type:'i'},e4:{color:'b',type:'g'},e5:{color:'b',type:'p'}};const result=guardianCapture(protectedTarget,'d4','e5',8);assert.equal(result.board.e5.type,'i');assert.equal(result.captured.length,1);
});

test('Necromancer revives a captured friendly piece for exactly five plies',()=>{
 const board={a1:{color:'w',type:'z'}},graveyard=[{color:'w',type:'r',id:'lost-rook'}];
 const revived=revivePiece(board,graveyard,0,'w','b2',3);
 assert.equal(revived.b2.revived,true);
 assert.equal(revived.b2.revivedUntil,8);
 assert.ok(expireRevivedPieces(revived,7).b2);
 assert.ok(!expireRevivedPieces(revived,8).b2);
});

test('Cannibal inherits the Guardian 3x3 passive aura', () => {
 const board={d4:{color:'w',type:'c',abilities:['g']},e4:{color:'w',type:'n'},e5:{color:'b',type:'r'}};
 assert.equal(guardianAt(board,'e4','w',8),true);
 assert.equal(guardianAt(board,'d4','w',8),false);
 const result=guardianCapture(board,'e5','e4',8);
 assert.equal(result.annihilated,true);
 assert.deepEqual(Object.keys(result.board),['d4']);
});

test('Cannibal inherits the Assassin alternating movement pattern', () => {
 const board={d4:{color:'w',type:'c',abilities:['a']}};
 assert.ok(assassinMoves(board,'d4',8,8,[],'b').includes('e5'));
 assert.ok(!assassinMoves(board,'d4',8,8,[],'b').includes('d5'));
 assert.ok(assassinMoves(board,'d4',8,8,[],'r').includes('d5'));
});

test('Cannibal accumulates every requested ability from the eight special pieces', () => {
 const cannibal={color:'w',type:'c',abilities:[]};
 const eaten=[
  {type:'z'}, {type:'s',king:true}, {type:'a'}, {type:'q'},
  {type:'n'}, {type:'m'}, {type:'g'}, {type:'t'}
 ];
 const result=inheritCannibalAbilities(cannibal,eaten);
 assert.deepEqual(result.abilities,['z','s','a','q','n','m','g','t']);
 assert.equal(result.king,true);
});

test('Necromancer graveyard records only pieces directly captured from the opponent', () => {
 const existing=[{id:'old',type:'r',color:'w'}];
 const captured=[
  {id:'enemy-pawn',type:'p',color:'b'},
  {id:'friendly-guardian',type:'g',color:'w'},
  {id:'enemy-knight',type:'n',color:'b'}
 ];
 const result=recordOpponentCaptures(existing,captured,'w');
 assert.deepEqual(result.map(piece=>piece.id),['old','enemy-pawn','enemy-knight']);
});

test('No removed pieces means no Necromancer revival entries', () => {
 assert.deepEqual(recordOpponentCaptures([],[], 'w'),[]);
});
