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
import checker from '../icons/checker.png';
import assassin from '../icons/Assassin.png';
import guardian from '../icons/Guardian.png';
import necromancer from '../icons/Necromancer.png';
import snail from '../icons/Snail.png';
import advancedPawn from '../icons/Advanced_pawn.png';

const icons={b:bishop,k:king,n:knight,p:pawn,q:queen,r:rook,c:cannibalKing,t:telekinesis,m:beam,s:checker,a:assassin,g:guardian,z:necromancer,i:snail,u:advancedPawn};
const names={k:'король',q:'ферзь',r:'ладья',b:'слон',n:'конь',p:'пешка',c:'король-каннибал',t:'телекинетик',m:'луч',s:'шашка',a:'ассасин',g:'страж',z:'некромант',i:'бессмертная улитка',u:'улучшенная пешка'};

export default function PieceIcon({color='w',type='p',king=false,className='',size='1em',title}){
  const white=color==='w'||color==='white';
  return <span className="piece-icon-frame" style={{position:'relative',display:'block',flex:'0 0 auto',width:size,height:size}}>
    <img
      className={['piece-icon',white?'piece-icon-white':'piece-icon-black',`piece-icon-custom-${type}`,className].filter(Boolean).join(' ')}
      src={icons[type]||pawn}
      width="100%"
      height="100%"
      alt={title||((white?'Белая':'Чёрная')+' '+(names[type]||'фигура'))}
      draggable="false"
      style={{display:'block',width:'100%',height:'100%',objectFit:'contain'}}
    />
    {type==='s'&&king&&<span className="checker-crown" aria-hidden="true">♛</span>}
  </span>;
}
