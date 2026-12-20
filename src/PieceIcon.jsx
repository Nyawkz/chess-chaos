import React from 'react';
import bishop from '../icons/bishop.png';
import king from '../icons/king.png';
import knight from '../icons/knight.png';
import pawn from '../icons/pawn.png';
import queen from '../icons/queen.png';
import rook from '../icons/rook.png';
import cannibalKing from '../icons/Cannibal_king.png';
import telekinesis from '../icons/Telekinesis.png';
import beam from '../icons/beam.png';

const icons={b:bishop,k:king,n:knight,p:pawn,q:queen,r:rook,c:cannibalKing,t:telekinesis,m:beam};
const names={k:'король',q:'ферзь',r:'ладья',b:'слон',n:'конь',p:'пешка',c:'король-каннибал',t:'телекинетик',m:'луч'};

export default function PieceIcon({color='w',type='p',className='',size='1em',title}){
  const white=color==='w'||color==='white';
  return <img
    className={['piece-icon',white?'piece-icon-white':'piece-icon-black',className].filter(Boolean).join(' ')}
    src={icons[type]||pawn}
    width={size}
    height={size}
    alt={title||((white?'Белая':'Чёрная')+' '+(names[type]||'фигура'))}
    draggable="false"
    style={{display:'block',flex:'0 0 auto',objectFit:'contain'}}
  />;
}
