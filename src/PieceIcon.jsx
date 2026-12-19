import React from 'react';

const shapes={
 p:<><path d="M50 12c-8 0-13 6-13 14 0 7 4 12 10 14l-4 8H34l-5 25h42l-5-25H57l-4-8c6-2 10-7 10-14 0-8-5-14-13-14Z"/></>,
 r:<><path d="M24 13h12v10h8V13h12v10h8V13h12v22l-7 5-4 32H25l-4-32-7-5V13h10v10Z"/></>,
 n:<><path d="M23 70c2-13 8-24 19-32l-7-17 13-9 12 13c13 4 20 17 20 34v11H23Z"/><path d="M43 30l-9-5 2-8 10 5Z" fill="currentColor" stroke="none"/></>,
 b:<><path d="M50 10c-9 0-15 7-15 15 0 6 3 10 8 13-7 7-12 17-13 31h40c-1-14-6-24-13-31 5-3 8-7 8-13 0-8-6-15-15-15Z"/><path d="M43 17l14 17" fill="none" stroke="var(--piece-line)" strokeWidth="4" strokeLinecap="round"/></>,
 q:<><path d="M19 18l13 13 18-19 18 19 13-13-6 28-5 24H29l-5-24Z"/><circle cx="19" cy="15" r="5"/><circle cx="50" cy="9" r="5"/><circle cx="81" cy="15" r="5"/></>,
 k:<><path d="M44 9h12v12h12v10H56v9c12 6 19 17 20 34H24c1-17 8-28 20-34v-9H32V21h12Z"/></>
};
export default function PieceIcon({color='w',type='p',className='',size='1em',title}){
 const white=color==='w'||color==='white';
 return <svg className={className} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title||((white?'Белая':'Чёрная')+' '+({k:'король',q:'ферзь',r:'ладья',b:'слон',n:'конь',p:'пешка'}[type]||'фигура'))} style={{'--piece-fill':white?'#f7f5e9':'#222b25','--piece-line':white?'#8a9585':'#0d130f',color:white?'#f7f5e9':'#222b25',display:'block',flex:'0 0 auto'}}>
  <g fill="var(--piece-fill)" stroke="var(--piece-line)" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">{shapes[type]||shapes.p}<path d="M25 73h50l5 9H20Z"/><path d="M16 83h68v7H16Z"/></g>
 </svg>;
}
