import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { supabase } from './supabase.js';
import PieceIcon from './PieceIcon.jsx';
import AuthControls from './AuthControls.jsx';
import { readSavedMaps } from './mapSecurity.js';
import { ArrowLeft, Search, Eye, Swords, Trophy, Clock3, LockKeyhole, X, Flag, MessageCircle, RefreshCw } from 'lucide-react';

const CONTROLS = {
  bullet: ['1+0','1+1','2+0'],
  blitz: ['3+0','5+0','5+5'],
  rapid: ['10+0','10+1','15+0'],
};
const LABELS = { bullet: 'ПУЛЯ', blitz: 'БЛИЦ', rapid: 'РАПИД' };
const timeLabel = value => String(value||'').endsWith('+0') ? String(value).slice(0,-2) : value;
const APP_VERSION = '0.1.5';
const CLASSIC_MAP = {
  id: 'classic', name: 'Классическая', width: 8, height: 8,
  board: Object.fromEntries(
    ['rnbqkbnr','pppppppp'].flatMap((row, ri) => [...row].map((type, i) => [
      String.fromCharCode(97+i)+(ri===0?'1':'2'), {color:'b',type}
    ])).concat(
      [...'PPPPPPPP'].map((type,i)=>[String.fromCharCode(97+i)+'7',{color:'w',type:type.toLowerCase()}]),
      [...'RNBQKBNR'].map((type,i)=>[String.fromCharCode(97+i)+'8',{color:'w',type:type.toLowerCase()}])
    )
  )
};
const getFenFromMap = map => {
  if (!map || map.width !== 8 || map.height !== 8) return new Chess().fen();
  const rows = [];
  for (let rank=8; rank>=1; rank--) {
    let row='', empty=0;
    for (let file=0; file<8; file++) {
      const piece=map.board?.[String.fromCharCode(97+file)+(9-rank)];
      if (!piece) { empty++; continue; }
      if (empty) { row+=empty; empty=0; }
      const char=String(piece.type||'p').toLowerCase();
      row += piece.color==='w' ? char.toUpperCase() : char;
    }
    if (empty) row+=empty;
    rows.push(row);
  }
  const board=map.board||{};
  const rights=(board.e8?.type==='k'&&board.e8?.color==='w'&&board.a8?.type==='r'&&board.a8?.color==='w'&&board.h8?.type==='r'&&board.h8?.color==='w'?'KQ':'')+(board.e1?.type==='k'&&board.e1?.color==='b'&&board.a1?.type==='r'&&board.a1?.color==='b'&&board.h1?.type==='r'&&board.h1?.color==='b'?'kq':'');
  return rows.join('/')+' w '+(rights||'-')+' - 0 1';
};
const digest = async value => {
  if (!value) return '';
  const encoder=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',encoder.encode(value),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode('chess-chaos-online-password-v1'),iterations:120000},key,256);
  return 'pbkdf2$120000
  const total=Math.max(0,Math.ceil(ms/1000));
  return Math.floor(total/60)+':'+String(total%60).padStart(2,'0');
};
const getLocalWorkerVersion = async () => {
  const registration = await navigator.serviceWorker?.getRegistration();
  const target = navigator.serviceWorker?.controller || registration?.active;
  if (!target) return APP_VERSION;
  return new Promise(resolve => {
    const channel=new MessageChannel();
    const timeout=setTimeout(()=>{channel.port1.close();resolve(APP_VERSION)},1200);
    channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();resolve(e.data?.version||APP_VERSION)};
    target.postMessage({type:'GET_APP_VERSION'},[channel.port2]);
  });
};

function OnlineMatch({ gameId, onBack, spectator=false }) {
  const [game,setGame]=useState(null);
  const [players,setPlayers]=useState({});
  const [ratings,setRatings]=useState({});
  const [selected,setSelected]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [chat,setChat]=useState([]);
  const [message,setMessage]=useState('');
  const [clockNow,setClockNow]=useState(Date.now());
  const [ratingChange,setRatingChange]=useState(null);
  const [analysis,setAnalysis]=useState([]);
  const [analyzing,setAnalyzing]=useState(false);
  const channelRef=useRef(null);
  const timeoutSent=useRef(false);
  const [user,setUser]=useState(null);

  useEffect(()=>{
    let active=true;
    supabase.auth.getUser().then(({data})=>{if(active)setUser(data.user||null)});
    supabase.from('online_games').select('*').eq('id',gameId).single().then(({data,error:e})=>{
      if(!active)return;
      if(e)setError(e.message); else setGame(data);
    });
    const channel=supabase.channel('online-game-'+gameId)
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'online_games',filter:'id=eq.'+gameId},payload=>setGame(payload.new))
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'online_chat',filter:'game_id=eq.'+gameId},payload=>setChat(old=>[...old,payload.new]))
      .subscribe();
    channelRef.current=channel;
    supabase.from('online_chat').select('*').eq('game_id',gameId).order('created_at',{ascending:true}).limit(80)
      .then(({data})=>{if(active&&data)setChat(data)});
    const timer=setInterval(()=>setClockNow(Date.now()),250);
    return ()=>{active=false;clearInterval(timer);supabase.removeChannel(channel)};
  },[gameId]);

  useEffect(()=>{
    const ids=[...new Set(chat.map(item=>item.user_id).filter(Boolean))];
    if(!ids.length)return;
    supabase.from('profiles').select('id,username').in('id',ids).then(({data})=>{
      if(!data)return;
      setPlayers(old=>({...old,...Object.fromEntries(data.map(p=>[p.id,p]))}));
    });
  },[chat]);
  useEffect(()=>{
    if(!game)return;
    const ids=[game.white_id,game.black_id].filter(Boolean);
    supabase.from('profiles').select('id,username,avatar').in('id',ids).then(({data})=>{
      const next={};(data||[]).forEach(p=>next[p.id]=p);setPlayers(old=>({...old,...next}));
    });
    supabase.from('player_ratings').select('*').in('user_id',ids).then(({data})=>{
      const next={};(data||[]).forEach(p=>next[p.user_id]=p);setRatings(next);
    });
  },[game?.white_id,game?.black_id,game?.speed]);

  const fen = useMemo(()=>{
    if(!game)return new Chess().fen();
    if(game.moves?.length)return game.fen;
    if(game.is_custom&&game.map_data)return getFenFromMap(game.map_data);
    return game.fen||game.initial_fen;
  },[game]);
  const chess = useMemo(()=>{try{return new Chess(fen)}catch{return new Chess()}},[fen]);
  const isWhite=game&&user&&game.white_id===user.id;
  const isBlack=game&&user&&game.black_id===user.id;
  const myTurn=!spectator&&game?.status==='active'&&((isWhite&&chess.turn()==='w')||(isBlack&&chess.turn()==='b'));
  const whiteElapsed=game&&chess.turn()==='w'&&game.status==='active'?Math.max(0,clockNow-new Date(game.turn_started_at).getTime()):0;
  const blackElapsed=game&&chess.turn()==='b'&&game.status==='active'?Math.max(0,clockNow-new Date(game.turn_started_at).getTime()):0;
  const whiteClock=Math.max(0,(game?.white_ms||0)-whiteElapsed);
  const blackClock=Math.max(0,(game?.black_ms||0)-blackElapsed);
  const speedKey=game?.speed||'blitz';
  const displayName=id=>!id?'Ожидание':game?.[id===game.white_id?'white_is_anonymous':'black_is_anonymous']?'Anon':players[id]?.username||'Игрок';
  const orientation=spectator||isWhite||(!isWhite&&!isBlack)?'white':'black';

  useEffect(()=>{
    if(!game||game.status!=='active'||spectator||timeoutSent.current)return;
    const activeClock=chess.turn()==='w'?whiteClock:blackClock;
    if(!isWhite&&!isBlack||activeClock>0)return;
    timeoutSent.current=true;
    supabase.functions.invoke('online-move',{body:{action:'timeout',gameId}}).then(({error:e})=>{
      if(e)setError(e.message);
    });
  },[whiteClock,blackClock,game?.status,spectator,isWhite,isBlack,gameId]);

  async function playMove(from,to){
    if(!myTurn||busy)return;
    const candidates=chess.moves({square:from,verbose:true}).filter(m=>m.to===to);
    if(!candidates.length)return;
    const promotion=candidates.some(m=>m.promotion)?'q':undefined;
    setBusy(true);setError('');
    const {data,error:e}=await supabase.functions.invoke('online-move',{
      body:{action:'move',gameId,move:{from,to,...(promotion?{promotion}:{})}}
    });
    if(e){let message=e.message;try{const payload=await e.context?.json();if(payload?.error)message=payload.error}catch{}setError(message)}
    else if(data?.game){setGame(data.game);if(data.ratingChange)setRatingChange(data.ratingChange)}
    setBusy(false);setSelected(null);
  }
  function clickSquare(square){
    if(!myTurn||busy)return;
    if(selected&&chess.moves({square:selected,verbose:true}).some(m=>m.to===square)){playMove(selected,square);return}
    const piece=chess.get(square);
    if(piece&&piece.color===chess.turn())setSelected(square);else setSelected(null);
  }
  async function resign(){
    if(!game||game.status!=='active'||(!isWhite&&!isBlack))return;
    if(!window.confirm('Сдаться в этой партии?'))return;
    setBusy(true);
    const {data,error:e}=await supabase.functions.invoke('online-move',{body:{action:'resign',gameId}});
    if(e)setError(e.message);else if(data?.game){setGame(data.game);setRatingChange(data.ratingChange)}
    setBusy(false);
  }
  async function analyzeFinishedGame(){
    if(!game||game.status!=='finished'||!game.moves?.length||analyzing)return;
    setAnalyzing(true);setAnalysis([]);setError('');
    const initialFen=game.is_custom&&game.map_data?getFenFromMap(game.map_data):game.initial_fen;
    const history=game.moves;
    let worker;
    try{
      const results=await new Promise((resolve,reject)=>{
        worker=new Worker(import.meta.env.BASE_URL+'stockfish-19-lite-single.js');
        let stage='init',index=0,beforeScore=0,afterScore=0,bestMove='',timer;
        const output=[];
        const cleanup=()=>{clearTimeout(timer);worker?.terminate();worker=null};
        const fail=message=>{cleanup();reject(new Error(message))};
        const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>fail('Stockfish не ответил вовремя.'),45000)};
        const startBefore=()=>{
          if(index>=history.length){cleanup();resolve(output);return}
          stage='before';beforeScore=0;afterScore=0;bestMove='';
          const beforeFen=index===0?initialFen:history[index-1].fen;
          worker.postMessage('position fen '+beforeFen);worker.postMessage('go depth 12');arm();
        };
        worker.onmessage=event=>{
          const line=String(event.data);
          if(line==='uciok'){worker.postMessage('isready');arm();return}
          if(line==='readyok'&&stage==='init'){startBefore();return}
          const score=line.match(/score (cp|mate) (-?\d+)/);
          if(score){const n=Number(score[2]);const value=score[1]==='mate'?(n>0?100000:-100000):n;if(stage==='before')beforeScore=value;else if(stage==='after')afterScore=value}
          if(line.startsWith('bestmove')){
            const move=line.split(/\s+/)[1]||'';
            if(stage==='before'){
              bestMove=move;stage='after';worker.postMessage('position fen '+history[index].fen);worker.postMessage('go depth 12');arm();return;
            }
            if(stage==='after'){
              const item=history[index],expected=item.from+item.to+(item.promotion||''),loss=Math.max(0,beforeScore+afterScore);
              let quality='blunder';
              if(bestMove===expected&&loss<=15)quality='best';
              else if(loss<=35)quality='good';
              else if(loss<=75)quality='inaccuracy';
              else if(loss<=150)quality='mistake';
              output.push({san:item.san,color:item.color,loss,quality,index});
              setAnalysis(output.slice());
              index++;startBefore();
            }
          }
        };
        worker.onerror=()=>fail('Не удалось запустить Stockfish для анализа.');
        worker.postMessage('uci');arm();
      });
      setAnalysis(results);
    }catch(e){setError(e.message||'Ошибка анализа партии.')}
    finally{worker?.terminate();setAnalyzing(false)}
  }
  async function sendChat(e){
    e.preventDefault();
    const clean=message.trim().slice(0,500);
    if(!clean||!user||user.is_anonymous)return;
    const {error:e2}=await supabase.from('online_chat').insert({game_id:gameId,user_id:user.id,message:clean});
    if(e2)setError(e2.message);else setMessage('');
  }

  if(!game)return <section className="online-match"><button className="online-back" onClick={onBack}><ArrowLeft/> НАЗАД</button><p>{error||'Загружаем партию…'}</p></section>;
  const files=orientation==='white'?['a','b','c','d','e','f','g','h']:['h','g','f','e','d','c','b','a'];
  const ranks=orientation==='white'?[8,7,6,5,4,3,2,1]:[1,2,3,4,5,6,7,8];
  const legal=selected?chess.moves({square:selected,verbose:true}).map(m=>m.to):[];
  const myRating=ratings[user?.id]?.[speedKey];
  return <section className="online-match">
    <div className="online-match-head"><button className="online-back" onClick={onBack}><ArrowLeft size={16}/> НАЗАД</button><span>{game.is_custom?game.board_name:'КЛАССИЧЕСКАЯ ПАРТИЯ'} · {timeLabel(game.time_control)}</span><span className={'online-live-state '+game.status}>{game.status==='active'?'LIVE':game.status==='finished'?'ЗАВЕРШЕНА':'ОЖИДАНИЕ'}</span></div>
    <div className="online-players">
      {(orientation==='white'?['black','white']:['white','black']).map(color=>{
        const id=color==='white'?game.white_id:game.black_id,anonymous=color==='white'?game.white_is_anonymous:game.black_is_anonymous;
        const clock=color==='white'?whiteClock:blackClock;
        return <div key={color} className="online-player"><span className="online-avatar">{color==='white'?'♔':'♚'}</span><span><b>{displayName(id)}</b><small>{anonymous?'Без рейтинга':ratings[id]?.[speedKey]??'—'} ELO</small></span><strong className={chess.turn()===(color==='white'?'w':'b')&&game.status==='active'?'clock-running':''}>{formatTime(clock)}</strong></div>;
      })}
    </div>
    <div className="online-board-wrap"><div className="online-board">{ranks.map((rank,ri)=>files.map((file,fi)=>{
      const square=file+rank,piece=chess.get(square),light=(ri+fi)%2===0;
      return <button key={square} className={'online-square '+(light?'light':'dark')+(selected===square?' selected':'')+(legal.includes(square)?' legal':'')} onClick={()=>clickSquare(square)} disabled={!myTurn||busy}>
        {fi===0&&<small>{rank}</small>}{ri===7&&<small className="file">{file}</small>}
        {piece&&<PieceIcon color={piece.color} type={piece.type} size="86%"/>}
        {legal.includes(square)&&<i/>}
      </button>;
    }))}</div></div>
    {game.status==='finished'&&<div className="online-result">{game.winner==='draw'?'НИЧЬЯ':game.winner==='white'?'ПОБЕДА БЕЛЫХ':'ПОБЕДА ЧЁРНЫХ'} · {game.result_reason||'ИТОГ'}{ratingChange&&<small> ELO: {JSON.stringify(ratingChange)}</small>}</div>}
    {game.status==='finished'&&<div className="online-postgame"><button onClick={analyzeFinishedGame} disabled={analyzing||!game.moves?.length}>{analyzing?'АНАЛИЗИРУЕМ…':'АНАЛИЗ ВСЕХ ХОДОВ · STOCKFISH'}</button>{analysis.map((a,i)=><span key={i} className={'online-analysis-'+a.quality}>{i+1}. {a.san} · {a.quality.toUpperCase()} · {a.loss} cp</span>)}</div>}
    {error&&<div className="online-error">{error}</div>}
    <div className="online-match-actions">{!spectator&&game.status==='active'&&(isWhite||isBlack)&&<button onClick={resign} disabled={busy}><Flag size={14}/> СДАТЬСЯ</button>}<span>{game.moves?.length||0} ПОЛУХОДОВ</span></div>
    <div className="online-chat">
      <div className="online-chat-title"><MessageCircle size={14}/> ЧАТ ПАРТИИ</div>
      <div className="online-chat-messages">{chat.map(item=><p key={item.id}><b>{players[item.user_id]?.username||'Игрок'}</b> {item.message}</p>)}</div>
      {user&&!user.is_anonymous?<form onSubmit={sendChat}><input value={message} onChange={e=>setMessage(e.target.value)} maxLength={500} placeholder="Сообщение…"/><button disabled={!message.trim()}>ОТПРАВИТЬ</button></form>:<small>Чат доступен зарегистрированным игрокам.</small>}
    </div>
  </section>;
}

export default function OnlineLobby({onBack,onRequestUpdate,savedMaps:mapsProp=[]}) {
  const [tab,setTab]=useState('random');
  const [speed,setSpeed]=useState('blitz');
  const [timeControl,setTimeControl]=useState('5+0');
  const [queueing,setQueueing]=useState(false);
  const [searchStartedAt,setSearchStartedAt]=useState(0);
  const [gameId,setGameId]=useState('');
  const [spectator,setSpectator]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [access,setAccess]=useState('checking');
  const [remoteVersion,setRemoteVersion]=useState('');
  const [customGames,setCustomGames]=useState([]);
  const [liveGames,setLiveGames]=useState([]);
  const [savedMaps,setSavedMaps]=useState(mapsProp.length?mapsProp:readSavedMaps());
  const [mapId,setMapId]=useState('classic');
  const [rated,setRated]=useState(true);
  const [password,setPassword]=useState('');
  const [joinPassword,setJoinPassword]=useState('');
  const [selectedGame,setSelectedGame]=useState(null);
  const [filterSpeed,setFilterSpeed]=useState('all');
  const [filterTime,setFilterTime]=useState('all');
  const [filterPassword,setFilterPassword]=useState('all');
  const [searchTerm,setSearchTerm]=useState('');
  const [filterRules,setFilterRules]=useState('all');
  const [customPage,setCustomPage]=useState(0);
  const [user,setUser]=useState(null);

  useEffect(()=>{
    let alive=true;
    const check=async()=>{
      if(!navigator.onLine){if(alive)setAccess('offline');return}
      try{
        const local=await getLocalWorkerVersion();
        const response=await fetch(import.meta.env.BASE_URL+'version.json?online-check='+Date.now(),{cache:'no-store'});
        if(!response.ok)throw new Error('Не удалось проверить версию приложения.');
        const remote=await response.json();
        if(!alive)return;
        setRemoteVersion(remote.version||'');
        const parts=v=>String(v||'0').split('.').map(Number);
        const compare=(a,b)=>{for(let i=0;i<Math.max(parts(a).length,parts(b).length);i++){const d=(parts(a)[i]||0)-(parts(b)[i]||0);if(d)return d}return 0};
        if(compare(local,remote.version)<0)setAccess('outdated');
        else setAccess('ready');
      }catch(e){if(alive)setAccess(navigator.onLine?'error':'offline')}
    };
    check();
    const online=()=>check(),offline=()=>setAccess('offline');
    window.addEventListener('online',online);window.addEventListener('offline',offline);
    return()=>{alive=false;window.removeEventListener('online',online);window.removeEventListener('offline',offline)};
  },[]);

  useEffect(()=>{
    supabase.auth.getUser().then(({data})=>setUser(data.user||null));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>setUser(session?.user||null));
    return()=>subscription.unsubscribe();
  },[]);

  async function ensureIdentity(){
    const {data:{session}}=await supabase.auth.getSession();
    if(session?.user){setUser(session.user);return session.user}
    const {data,error:e}=await supabase.auth.signInAnonymously();
    if(e)throw new Error('Не удалось создать гостевую сессию. Проверьте, включены ли Anonymous Sign-Ins в Supabase: '+e.message);
    setUser(data.user);return data.user;
  }
  async function findOpponent(){
    setBusy(true);setError('');
    try{
      await ensureIdentity();
      const {data,error:e}=await supabase.rpc('find_random_match',{p_speed:speed,p_time_control:timeControl});
      if(e)throw e;
      const result=Array.isArray(data)?data[0]:data;
      if(result?.matched&&result.game_id){setGameId(result.game_id);setQueueing(false)}
      else {setSearchStartedAt(Date.now());setQueueing(true)}
    }catch(e){setError(e.message||'Не удалось начать поиск.')}
    finally{setBusy(false)}
  }
  useEffect(()=>{
    if(!queueing)return;
    let active=true,timeout;
    const poll=async()=>{
      const {data,error:e}=await supabase.rpc('get_my_queue_status');
      if(!active)return;
      if(e){setError(e.message);setQueueing(false);return}
      const status=Array.isArray(data)?data[0]:data;
      if(status?.status==='matched'&&status.game_id){setGameId(status.game_id);setQueueing(false);return}
      if(!status?.status&&searchStartedAt&&Date.now()-searchStartedAt>95000){setQueueing(false);setError('Соперник не найден. Попробуй начать поиск ещё раз.');return}
      timeout=setTimeout(poll,2200);
    };
    timeout=setTimeout(poll,1800);
    return()=>{active=false;clearTimeout(timeout)};
  },[queueing,searchStartedAt]);
  useEffect(()=>()=>{supabase.auth.getSession().then(({data})=>{if(data.session)supabase.rpc('cancel_random_queue')})},[]);
  async function cancelSearch(){
    await supabase.rpc('cancel_random_queue');setQueueing(false);
  }
  async function refreshGames(){
    const [custom,live]=await Promise.all([
      supabase.from('online_games').select('*').eq('is_custom',true).eq('status','waiting').eq('is_public',true).order('created_at',{ascending:false}).limit(40),
      supabase.from('online_games').select('*').eq('status','active').eq('is_public',true).order('created_at',{ascending:false}).limit(40)
    ]);
    const all=[...(custom.data||[]),...(live.data||[])];
    const ids=[...new Set(all.flatMap(g=>[g.white_id,g.black_id]).filter(Boolean))];
    const [profilesResult,ratingsResult]=ids.length?await Promise.all([
      supabase.from('profiles').select('id,username').in('id',ids),
      supabase.from('player_ratings').select('user_id,bullet,blitz,rapid').in('user_id',ids)
    ]):[{data:[]},{data:[]}];
    const names=Object.fromEntries((profilesResult.data||[]).map(p=>[p.id,p.username]));
    const ratingRows=Object.fromEntries((ratingsResult.data||[]).map(p=>[p.user_id,p]));
    const decorate=g=>({...g,white_name:g.white_is_anonymous?'Anon':names[g.white_id]||'Игрок',black_name:g.black_id?(g.black_is_anonymous?'Anon':names[g.black_id]||'Игрок'):'Ожидание',white_rating:g.white_is_anonymous?null:ratingRows[g.white_id]?.[g.speed]??null,black_rating:g.black_is_anonymous?null:ratingRows[g.black_id]?.[g.speed]??null,creator_name:g.white_is_anonymous?'Anon':names[g.white_id]||'Игрок',creator_rating:g.white_is_anonymous?null:ratingRows[g.white_id]?.[g.speed]??null});
    if(custom.data)setCustomGames(custom.data.map(decorate));
    if(live.data)setLiveGames(live.data.map(decorate));
  }
  useEffect(()=>{if(access!=='ready')return;refreshGames();const id=setInterval(refreshGames,10000);return()=>clearInterval(id)},[access]);
  const filteredGames=customGames.filter(g=>(filterSpeed==='all'||g.speed===filterSpeed)&&(filterTime==='all'||g.time_control===filterTime)&&(filterPassword==='all'||(filterPassword==='protected'?!!g.has_password:!g.has_password))&&(filterRules==='all'||!Object.keys(g.special_rules||{}).length)&&(!searchTerm||String(g.board_name||'').toLowerCase().includes(searchTerm.toLowerCase())||String(g.creator_name||'').toLowerCase().includes(searchTerm.toLowerCase())));
  const visibleCustomGames=filteredGames.slice(customPage*5,customPage*5+5);
  useEffect(()=>setCustomPage(0),[filterSpeed,filterTime,filterPassword,filterRules,searchTerm]);
  const mapList=[CLASSIC_MAP,...savedMaps];
  const chosenMap=mapList.find(m=>m.id===mapId)||CLASSIC_MAP;
  async function createCustom(){
    setBusy(true);setError('');
    try{
      if(chosenMap.width!==8||chosenMap.height!==8)throw new Error('Онлайн-движок пока поддерживает пользовательские карты 8×8. Карты другого размера можно будет добавить после подключения движка шахматных вариантов.');
      const kings=Object.values(chosenMap.board||{}).filter(p=>p.type==='k');
      if(kings.filter(p=>p.color==='w').length!==1||kings.filter(p=>p.color==='b').length!==1)throw new Error('На карте должен быть ровно один белый и один чёрный король.');
      const identity=await ensureIdentity();
      if(rated&&identity.is_anonymous)throw new Error('Для рейтинговой партии нужно войти в зарегистрированный аккаунт.');
      const passwordDigest=await digest(password);
      const {data,error:e}=await supabase.rpc('create_custom_online_game',{
        p_speed:speed,p_time_control:timeControl,p_rated:rated,p_is_public:true,p_password_digest:passwordDigest,
        p_map_data:chosenMap,p_board_name:chosenMap.name,p_board_width:chosenMap.width,p_board_height:chosenMap.height,
        p_special_rules:{}
      });
      if(e)throw e;
      setGameId(data);setSpectator(false);
    }catch(e){setError(e.message||'Не удалось создать партию.')}
    finally{setBusy(false)}
  }
  async function joinCustom(g){
    setBusy(true);setError('');
    try{
      await ensureIdentity();
      const passwordDigest=await digest(joinPassword);
      const {data,error:e}=await supabase.rpc('join_custom_online_game',{p_game_id:g.id,p_password_digest:passwordDigest});
      if(e)throw e;
      setGameId(data);setSpectator(false);setSelectedGame(null);setJoinPassword('');
    }catch(e){setError(e.message||'Не удалось присоединиться.')}
    finally{setBusy(false)}
  }
  async function openSpectator(g){
    setGameId(g.id);setSpectator(true);
  }

  if(gameId)return <OnlineMatch gameId={gameId} spectator={spectator} onBack={()=>{setGameId('');setSpectator(false);refreshGames()}}/>;
  if(access==='checking')return <main className="app-shell"><section className="online-screen"><button className="online-back" onClick={onBack}><ArrowLeft/> НАЗАД</button><p>Проверяем подключение и версию…</p></section></main>;
  if(access!=='ready')return <main className="app-shell"><section className="online-screen"><button className="online-back" onClick={onBack}><ArrowLeft/> НАЗАД</button><div className="online-gate"><Swords size={32}/><h2>{access==='offline'?'НЕТ ПОДКЛЮЧЕНИЯ К ИНТЕРНЕТУ':access==='outdated'?'НУЖНО ОБНОВИТЬ ИГРУ':'ОНЛАЙН НЕДОСТУПЕН'}</h2><p>{access==='offline'?'Подключитесь к интернету, чтобы искать соперников и подключаться к партиям.':access==='outdated'?'Версия игры на устройстве не совпадает с серверной. Обновите Chess Chaos перед входом в онлайн.':'Не удалось проверить версию. Проверьте подключение и попробуйте ещё раз.'}</p>{access==='outdated'?<button className="online-primary" onClick={onRequestUpdate}>ОБНОВИТЬ ИГРУ</button>:<button className="online-primary" onClick={()=>window.location.reload()}><RefreshCw size={15}/> ПОВТОРИТЬ ПРОВЕРКУ</button>}</div></section></main>;

  return <main className="app-shell"><section className="online-screen">
    <header className="online-header"><button className="online-back" onClick={onBack}><ArrowLeft size={16}/> НАЗАД</button><div><b>CHESS CHAOS / ONLINE</b><small>СЕТЕВАЯ ИГРА</small></div><span className="online-version">v{remoteVersion}</span><AuthControls/></header>
    <nav className="online-tabs">
      <button className={tab==='random'?'active':''} onClick={()=>setTab('random')}><Search/>СЛУЧАЙНО</button>
      <button className={tab==='custom'?'active':''} onClick={()=>{setTab('custom');refreshGames()}}><Swords/>ЗАОЧНЫЕ</button>
      <button className={tab==='spectate'?'active':''} onClick={()=>{setTab('spectate');refreshGames()}}><Eye/>ПРОСМОТР</button>
      <button className={tab==='tournaments'?'active':''} onClick={()=>setTab('tournaments')}><Trophy/>ТУРНИРЫ</button>
    </nav>
    {tab==='random'&&<div className="online-panel">
      <div className="online-section-kicker">01 / MATCHMAKING</div><h2>Найди соперника.</h2><p>Классические шахматы. Стороны определяются случайно.</p>
      <div className="online-speed-row">{Object.keys(CONTROLS).map(key=><button key={key} className={speed===key?'active':''} onClick={()=>{setSpeed(key);setTimeControl(CONTROLS[key][0])}}>{LABELS[key]}</button>)}</div>
      <div className="online-time-grid">{CONTROLS[speed].map(t=><button key={t} className={timeControl===t?'active':''} onClick={()=>setTimeControl(t)}><Clock3 size={15}/><b>{timeLabel(t)}</b></button>)}</div>
      <div className="online-rating-note"><span>РЕЙТИНГ</span><b>{user?.is_anonymous?'Без рейтинга':user?'Учитывается':'После входа в аккаунт'}</b><small>Гости играют примерно в диапазоне 300–600 ELO.</small></div>
      {queueing?<div className="online-searching"><i/><b>ИЩЕМ СОПЕРНИКА</b><small>{LABELS[speed]} · {timeControl}</small><button onClick={cancelSearch}>ОТМЕНИТЬ ПОИСК</button></div>:<button className="online-primary" disabled={busy} onClick={findOpponent}>{busy?'ПОДКЛЮЧАЕМСЯ…':'НАЙТИ СОПЕРНИКА'} <Search size={16}/></button>}
    </div>}
    {tab==='custom'&&<div className="online-panel online-custom-panel">
      <div className="online-section-kicker">02 / CUSTOM MATCHES</div><h2>Заочные партии.</h2>
      <div className="online-subtabs"><button className={!selectedGame?'active':''} onClick={()=>setSelectedGame(null)}>НАЙТИ</button><button onClick={()=>setSelectedGame({create:true})}>СОЗДАТЬ</button></div>
      {selectedGame?.create?<div className="online-create-form">
        <label>КАРТА<select value={mapId} onChange={e=>setMapId(e.target.value)}>{mapList.map(m=><option key={m.id} value={m.id}>{m.name} · {m.width}×{m.height}</option>)}</select></label>
        <label>КОНТРОЛЬ ВРЕМЕНИ<select value={speed} onChange={e=>{setSpeed(e.target.value);setTimeControl(CONTROLS[e.target.value][0])}}>{Object.keys(CONTROLS).map(k=><option key={k} value={k}>{LABELS[k]}</option>)}</select><select value={timeControl} onChange={e=>setTimeControl(e.target.value)}>{CONTROLS[speed].map(t=><option key={t} value={t}>{timeLabel(t)}</option>)}</select></label>
        <label className="online-check"><input type="checkbox" checked={rated} onChange={e=>setRated(e.target.checked)}/> РЕЙТИНГОВАЯ ПАРТИЯ</label>
        <label>ПАРОЛЬ ДЛЯ ДРУГА<input type="password" value={password} onChange={e=>setPassword(e.target.value)} maxLength={64} placeholder="Необязательно"/></label>
        <div className="online-rule-note">Дополнительные правила появятся здесь. Сейчас используются стандартные шахматные правила.</div>
        <button className="online-primary" onClick={createCustom} disabled={busy}>{busy?'СОЗДАЁМ…':'СОЗДАТЬ ПАРТИЮ'}</button>
      </div>:<><div className="online-search-bar"><Search size={14}/><input value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} placeholder="Название карты или никнейм"/></div><div className="online-filters"><select value={filterSpeed} onChange={e=>setFilterSpeed(e.target.value)}><option value="all">Любой режим</option>{Object.keys(CONTROLS).map(k=><option key={k} value={k}>{LABELS[k]}</option>)}</select><select value={filterTime} onChange={e=>setFilterTime(e.target.value)}><option value="all">Любое время</option>{Object.values(CONTROLS).flat().map(t=><option key={t}>{t}</option>)}</select><select value={filterPassword} onChange={e=>setFilterPassword(e.target.value)}><option value="all">Любой доступ</option><option value="open">Без пароля</option><option value="protected">С паролем</option></select><select value={filterRules} onChange={e=>setFilterRules(e.target.value)}><option value="all">Любые правила</option><option value="standard">Без доп. правил</option></select></div>
        {!selectedGame&&<div className="online-game-list">{filteredGames.length?visibleCustomGames.map(g=><button key={g.id} className="online-game-card" onClick={()=>setSelectedGame(g)}><b>{g.board_name}</b><span>{g.creator_name||'Игрок'} · {g.rated?(g.creator_rating===null?'без ELO':g.creator_rating+' ELO'):'дружеская'}</span><span>{LABELS[g.speed]} · {timeLabel(g.time_control)} · {g.board_width}×{g.board_height}</span><small>{g.rated?'РЕЙТИНГОВАЯ':'ДРУЖЕСКАЯ'} {g.has_password?' · 🔒 ПАРОЛЬ':''}</small></button>):<div className="online-empty">Пока нет ожидающих партий.</div>}</div>}{!selectedGame&&filteredGames.length>5&&<div className="online-page-controls"><button disabled={customPage===0} onClick={()=>setCustomPage(p=>Math.max(0,p-1))}>НАЗАД</button><span>{customPage+1} / {Math.ceil(filteredGames.length/5)}</span><button disabled={(customPage+1)*5>=filteredGames.length} onClick={()=>setCustomPage(p=>p+1)}>ДАЛЕЕ</button></div>}</>}
      {selectedGame&&!selectedGame.create&&<div className="online-preview">
        <button className="online-close" onClick={()=>setSelectedGame(null)}><X size={15}/></button><b>{selectedGame.board_name}</b><p>{selectedGame.creator_name||'Игрок'} · {selectedGame.rated?(selectedGame.creator_rating===null?'без ELO':selectedGame.creator_rating+' ELO'):'дружеская'}</p><p>{selectedGame.board_width}×{selectedGame.board_height} · {LABELS[selectedGame.speed]} · {timeLabel(selectedGame.time_control)}</p><small>{selectedGame.rated?'Рейтинговая партия':'Дружеская партия'} · {selectedGame.has_password?'Защищена паролем':'Без пароля'}</small><small>Правила: {Object.keys(selectedGame.special_rules||{}).length?'Дополнительные правила':'стандартные шахматы'}</small>
        {selectedGame.map_data?.board&&<div className="online-preview-board">{Array.from({length:8},(_,ri)=>Array.from({length:8},(_,fi)=>{const square=String.fromCharCode(97+fi)+(ri+1),piece=selectedGame.map_data.board[square];return <span key={square} className={(ri+fi)%2?'dark':'light'}>{piece&&<PieceIcon color={piece.color} type={piece.type} size="85%"/>}</span>}))}</div>}
        {selectedGame.has_password&&<input type="password" value={joinPassword} onChange={e=>setJoinPassword(e.target.value)} placeholder="Пароль партии"/>}
        <button className="online-primary" onClick={()=>joinCustom(selectedGame)} disabled={busy}>{busy?'ПОДКЛЮЧАЕМСЯ…':'ПРИНЯТЬ ПАРТИЮ'}</button>
      </div>}
    </div>}
    {tab==='spectate'&&<div className="online-panel"><div className="online-section-kicker">03 / LIVE GAMES</div><h2>Смотри партии.</h2><div className="online-game-list">{liveGames.length?liveGames.slice(0,5).map(g=><button key={g.id} className="online-game-card" onClick={()=>openSpectator(g)}><b>{g.white_name||'Игрок'} VS {g.black_name||'Игрок'}</b><span>{g.rated?`${g.white_rating??'—'} / ${g.black_rating??'—'} ELO`:'ДРУЖЕСКАЯ'}</span><span>{g.board_name||'Классическая'} · {g.speed.toUpperCase()} · {timeLabel(g.time_control)} · {g.is_custom?'ПОЛЬЗОВАТЕЛЬСКАЯ КАРТА '+g.board_width+'×'+g.board_height:'КЛАССИКА'}</span><small>{g.rated?'РЕЙТИНГОВАЯ':'ДРУЖЕСКАЯ'} · LIVE</small></button>):<div className="online-empty">Сейчас нет публичных активных партий.</div>}</div></div>}
    {tab==='tournaments'&&<div className="online-panel online-coming"><Trophy size={38}/><div className="online-section-kicker">04 / COMPETITIVE</div><h2>Турниры.</h2><p>Раздел в разработке. Здесь появятся сетки, расписание и таблицы лидеров.</p><span>COMING SOON</span></div>}
    {error&&<div className="online-error">{error}</div>}
    <footer className="online-footer">ГОСТЬ ИГРАЕТ КАК ANON · РЕЙТИНГ ДОСТУПЕН ПОСЛЕ РЕГИСТРАЦИИ</footer>
  </section></main>;
}
+[...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,'0')).join('');
};
const formatTime = ms => {
  const total=Math.max(0,Math.ceil(ms/1000));
  return Math.floor(total/60)+':'+String(total%60).padStart(2,'0');
};
const getLocalWorkerVersion = async () => {
  const registration = await navigator.serviceWorker?.getRegistration();
  const target = navigator.serviceWorker?.controller || registration?.active;
  if (!target) return APP_VERSION;
  return new Promise(resolve => {
    const channel=new MessageChannel();
    const timeout=setTimeout(()=>{channel.port1.close();resolve(APP_VERSION)},1200);
    channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();resolve(e.data?.version||APP_VERSION)};
    target.postMessage({type:'GET_APP_VERSION'},[channel.port2]);
  });
};

function OnlineMatch({ gameId, onBack, spectator=false }) {
  const [game,setGame]=useState(null);
  const [players,setPlayers]=useState({});
  const [ratings,setRatings]=useState({});
  const [selected,setSelected]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [chat,setChat]=useState([]);
  const [message,setMessage]=useState('');
  const [clockNow,setClockNow]=useState(Date.now());
  const [ratingChange,setRatingChange]=useState(null);
  const channelRef=useRef(null);
  const timeoutSent=useRef(false);
  const [user,setUser]=useState(null);

  useEffect(()=>{
    let active=true;
    supabase.auth.getUser().then(({data})=>{if(active)setUser(data.user||null)});
    supabase.from('online_games').select('*').eq('id',gameId).single().then(({data,error:e})=>{
      if(!active)return;
      if(e)setError(e.message); else setGame(data);
    });
    const channel=supabase.channel('online-game-'+gameId)
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'online_games',filter:'id=eq.'+gameId},payload=>setGame(payload.new))
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'online_chat',filter:'game_id=eq.'+gameId},payload=>setChat(old=>[...old,payload.new]))
      .subscribe();
    channelRef.current=channel;
    supabase.from('online_chat').select('*').eq('game_id',gameId).order('created_at',{ascending:true}).limit(80)
      .then(({data})=>{if(active&&data)setChat(data)});
    const timer=setInterval(()=>setClockNow(Date.now()),250);
    return ()=>{active=false;clearInterval(timer);supabase.removeChannel(channel)};
  },[gameId]);

  useEffect(()=>{
    if(!game)return;
    const ids=[game.white_id,game.black_id].filter(Boolean);
    supabase.from('profiles').select('id,username,avatar').in('id',ids).then(({data})=>{
      const next={};(data||[]).forEach(p=>next[p.id]=p);setPlayers(next);
    });
    supabase.from('player_ratings').select('*').in('user_id',ids).then(({data})=>{
      const next={};(data||[]).forEach(p=>next[p.user_id]=p);setRatings(next);
    });
  },[game?.white_id,game?.black_id,game?.speed]);

  const fen = useMemo(()=>{
    if(!game)return new Chess().fen();
    if(game.moves?.length)return game.fen;
    if(game.is_custom&&game.map_data)return getFenFromMap(game.map_data);
    return game.fen||game.initial_fen;
  },[game]);
  const chess = useMemo(()=>{try{return new Chess(fen)}catch{return new Chess()}},[fen]);
  const isWhite=game&&user&&game.white_id===user.id;
  const isBlack=game&&user&&game.black_id===user.id;
  const myTurn=!spectator&&game?.status==='active'&&((isWhite&&chess.turn()==='w')||(isBlack&&chess.turn()==='b'));
  const whiteElapsed=game&&chess.turn()==='w'&&game.status==='active'?Math.max(0,clockNow-new Date(game.turn_started_at).getTime()):0;
  const blackElapsed=game&&chess.turn()==='b'&&game.status==='active'?Math.max(0,clockNow-new Date(game.turn_started_at).getTime()):0;
  const whiteClock=Math.max(0,(game?.white_ms||0)-whiteElapsed);
  const blackClock=Math.max(0,(game?.black_ms||0)-blackElapsed);
  const speedKey=game?.speed||'blitz';
  const displayName=id=>!id?'Ожидание':game?.[id===game.white_id?'white_is_anonymous':'black_is_anonymous']?'Anon':players[id]?.username||'Игрок';
  const board=chess.board();

  useEffect(()=>{
    if(!game||game.status!=='active'||spectator||timeoutSent.current)return;
    const activeClock=chess.turn()==='w'?whiteClock:blackClock;
    if(!isWhite&&!isBlack||activeClock>0)return;
    timeoutSent.current=true;
    supabase.functions.invoke('online-move',{body:{action:'timeout',gameId}}).then(({error:e})=>{
      if(e)setError(e.message);
    });
  },[whiteClock,blackClock,game?.status,spectator,isWhite,isBlack,gameId]);

  async function playMove(from,to){
    if(!myTurn||busy)return;
    const candidates=chess.moves({square:from,verbose:true}).filter(m=>m.to===to);
    if(!candidates.length)return;
    const promotion=candidates.some(m=>m.promotion)?'q':undefined;
    setBusy(true);setError('');
    const {data,error:e}=await supabase.functions.invoke('online-move',{
      body:{action:'move',gameId,move:{from,to,...(promotion?{promotion}:{})}}
    });
    if(e){let message=e.message;try{const payload=await e.context?.json();if(payload?.error)message=payload.error}catch{}setError(message)}
    else if(data?.game){setGame(data.game);if(data.ratingChange)setRatingChange(data.ratingChange)}
    setBusy(false);setSelected(null);
  }
  function clickSquare(square){
    if(!myTurn||busy)return;
    if(selected&&chess.moves({square:selected,verbose:true}).some(m=>m.to===square)){playMove(selected,square);return}
    const piece=chess.get(square);
    if(piece&&piece.color===chess.turn())setSelected(square);else setSelected(null);
  }
  async function resign(){
    if(!game||game.status!=='active'||!myTurn)return;
    if(!window.confirm('Сдаться в этой партии?'))return;
    setBusy(true);
    const {data,error:e}=await supabase.functions.invoke('online-move',{body:{action:'resign',gameId}});
    if(e)setError(e.message);else if(data?.game){setGame(data.game);setRatingChange(data.ratingChange)}
    setBusy(false);
  }
  async function sendChat(e){
    e.preventDefault();
    const clean=message.trim().slice(0,500);
    if(!clean||!user||user.is_anonymous)return;
    const {error:e2}=await supabase.from('online_chat').insert({game_id:gameId,user_id:user.id,message:clean});
    if(e2)setError(e2.message);else setMessage('');
  }

  if(!game)return <section className="online-match"><button className="online-back" onClick={onBack}><ArrowLeft/> НАЗАД</button><p>{error||'Загружаем партию…'}</p></section>;
  const files=['a','b','c','d','e','f','g','h'];
  const ranks=[8,7,6,5,4,3,2,1];
  const legal=selected?chess.moves({square:selected,verbose:true}).map(m=>m.to):[];
  const myRating=ratings[user?.id]?.[speedKey];
  return <section className="online-match">
    <div className="online-match-head"><button className="online-back" onClick={onBack}><ArrowLeft size={16}/> НАЗАД</button><span>{game.is_custom?game.board_name:'КЛАССИЧЕСКАЯ ПАРТИЯ'} · {game.time_control}</span><span className={'online-live-state '+game.status}>{game.status==='active'?'LIVE':game.status==='finished'?'ЗАВЕРШЕНА':'ОЖИДАНИЕ'}</span></div>
    <div className="online-players">
      <div className="online-player"><span className="online-avatar">♚</span><span><b>{displayName(game.black_id)}</b><small>{game.black_is_anonymous?'Без рейтинга':ratings[game.black_id]?.[speedKey]??'—'} ELO</small></span><strong className={chess.turn()==='b'&&game.status==='active'?'clock-running':''}>{formatTime(blackClock)}</strong></div>
      <div className="online-player"><span className="online-avatar">♔</span><span><b>{displayName(game.white_id)}</b><small>{game.white_is_anonymous?'Без рейтинга':ratings[game.white_id]?.[speedKey]??'—'} ELO</small></span><strong className={chess.turn()==='w'&&game.status==='active'?'clock-running':''}>{formatTime(whiteClock)}</strong></div>
    </div>
    <div className="online-board-wrap"><div className="online-board">{ranks.map((rank,ri)=>files.map((file,fi)=>{
      const square=file+rank,piece=board[ri][fi],light=(ri+fi)%2===0;
      return <button key={square} className={'online-square '+(light?'light':'dark')+(selected===square?' selected':'')+(legal.includes(square)?' legal':'')} onClick={()=>clickSquare(square)} disabled={!myTurn||busy}>
        {fi===0&&<small>{rank}</small>}{ri===7&&<small className="file">{file}</small>}
        {piece&&<PieceIcon color={piece.color} type={piece.type} size="86%"/>}
        {legal.includes(square)&&<i/>}
      </button>;
    }))}</div></div>
    {game.status==='finished'&&<div className="online-result">{game.winner==='draw'?'НИЧЬЯ':game.winner==='white'?'ПОБЕДА БЕЛЫХ':'ПОБЕДА ЧЁРНЫХ'} · {game.result_reason||'ИТОГ'}{ratingChange&&<small> ELO: {JSON.stringify(ratingChange)}</small>}</div>}
    {error&&<div className="online-error">{error}</div>}
    <div className="online-match-actions">{!spectator&&game.status==='active'&&<button onClick={resign} disabled={busy}><Flag size={14}/> СДАТЬСЯ</button>}<span>{game.moves?.length||0} ПОЛУХОДОВ</span></div>
    <div className="online-chat">
      <div className="online-chat-title"><MessageCircle size={14}/> ЧАТ ПАРТИИ</div>
      <div className="online-chat-messages">{chat.map(item=><p key={item.id}><b>{players[item.user_id]?.username||'Игрок'}</b> {item.message}</p>)}</div>
      {user&&!user.is_anonymous?<form onSubmit={sendChat}><input value={message} onChange={e=>setMessage(e.target.value)} maxLength={500} placeholder="Сообщение…"/><button disabled={!message.trim()}>ОТПРАВИТЬ</button></form>:<small>Чат доступен зарегистрированным игрокам.</small>}
    </div>
  </section>;
}

export default function OnlineLobby({onBack,onRequestUpdate,savedMaps:mapsProp=[]}) {
  const [tab,setTab]=useState('random');
  const [speed,setSpeed]=useState('blitz');
  const [timeControl,setTimeControl]=useState('5+0');
  const [queueing,setQueueing]=useState(false);
  const [gameId,setGameId]=useState('');
  const [spectator,setSpectator]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [access,setAccess]=useState('checking');
  const [remoteVersion,setRemoteVersion]=useState('');
  const [customGames,setCustomGames]=useState([]);
  const [liveGames,setLiveGames]=useState([]);
  const [savedMaps,setSavedMaps]=useState(mapsProp.length?mapsProp:readSavedMaps());
  const [mapId,setMapId]=useState('classic');
  const [rated,setRated]=useState(true);
  const [password,setPassword]=useState('');
  const [joinPassword,setJoinPassword]=useState('');
  const [selectedGame,setSelectedGame]=useState(null);
  const [filterSpeed,setFilterSpeed]=useState('all');
  const [filterTime,setFilterTime]=useState('all');
  const [filterPassword,setFilterPassword]=useState('all');
  const [user,setUser]=useState(null);

  useEffect(()=>{
    let alive=true;
    const check=async()=>{
      if(!navigator.onLine){if(alive)setAccess('offline');return}
      try{
        const local=await getLocalWorkerVersion();
        const response=await fetch(import.meta.env.BASE_URL+'version.json?online-check='+Date.now(),{cache:'no-store'});
        if(!response.ok)throw new Error('Не удалось проверить версию приложения.');
        const remote=await response.json();
        if(!alive)return;
        setRemoteVersion(remote.version||'');
        const parts=v=>String(v||'0').split('.').map(Number);
        const compare=(a,b)=>{for(let i=0;i<Math.max(parts(a).length,parts(b).length);i++){const d=(parts(a)[i]||0)-(parts(b)[i]||0);if(d)return d}return 0};
        if(compare(local,remote.version)<0)setAccess('outdated');
        else if(compare(local,remote.version)>0)setAccess('outdated');
        else setAccess('ready');
      }catch(e){if(alive)setAccess(navigator.onLine?'error':'offline')}
    };
    check();
    const online=()=>check(),offline=()=>setAccess('offline');
    window.addEventListener('online',online);window.addEventListener('offline',offline);
    return()=>{alive=false;window.removeEventListener('online',online);window.removeEventListener('offline',offline)};
  },[]);

  useEffect(()=>{
    supabase.auth.getUser().then(({data})=>setUser(data.user||null));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>setUser(session?.user||null));
    return()=>subscription.unsubscribe();
  },[]);

  async function ensureIdentity(){
    const {data:{session}}=await supabase.auth.getSession();
    if(session?.user){setUser(session.user);return session.user}
    const {data,error:e}=await supabase.auth.signInAnonymously();
    if(e)throw new Error('Не удалось создать гостевую сессию. Проверьте, включены ли Anonymous Sign-Ins в Supabase: '+e.message);
    setUser(data.user);return data.user;
  }
  async function findOpponent(){
    setBusy(true);setError('');
    try{
      await ensureIdentity();
      const {data,error:e}=await supabase.rpc('find_random_match',{p_speed:speed,p_time_control:timeControl});
      if(e)throw e;
      const result=Array.isArray(data)?data[0]:data;
      if(result?.matched&&result.game_id){setGameId(result.game_id);setQueueing(false)}
      else setQueueing(true);
    }catch(e){setError(e.message||'Не удалось начать поиск.')}
    finally{setBusy(false)}
  }
  useEffect(()=>{
    if(!queueing)return;
    let active=true,timeout;
    const poll=async()=>{
      const {data,error:e}=await supabase.rpc('get_my_queue_status');
      if(!active)return;
      if(e){setError(e.message);setQueueing(false);return}
      const status=Array.isArray(data)?data[0]:data;
      if(status?.status==='matched'&&status.game_id){setGameId(status.game_id);setQueueing(false);return}
      timeout=setTimeout(poll,2200);
    };
    timeout=setTimeout(poll,1800);
    return()=>{active=false;clearTimeout(timeout)};
  },[queueing]);
  useEffect(()=>()=>{supabase.auth.getSession().then(({data})=>{if(data.session)supabase.rpc('cancel_random_queue')})},[]);
  async function cancelSearch(){
    await supabase.rpc('cancel_random_queue');setQueueing(false);
  }
  async function refreshGames(){
    const [custom,live]=await Promise.all([
      supabase.from('online_games').select('*').eq('is_custom',true).eq('status','waiting').eq('is_public',true).order('created_at',{ascending:false}).limit(40),
      supabase.from('online_games').select('*').eq('status','active').eq('is_public',true).order('created_at',{ascending:false}).limit(40)
    ]);
    const all=[...(custom.data||[]),...(live.data||[])];
    const ids=[...new Set(all.map(g=>g.white_id).filter(Boolean))];
    const [profilesResult,ratingsResult]=ids.length?await Promise.all([
      supabase.from('profiles').select('id,username').in('id',ids),
      supabase.from('player_ratings').select('user_id,bullet,blitz,rapid').in('user_id',ids)
    ]):[{data:[]},{data:[]}];
    const names=Object.fromEntries((profilesResult.data||[]).map(p=>[p.id,p.username]));
    const ratingRows=Object.fromEntries((ratingsResult.data||[]).map(p=>[p.user_id,p]));
    const decorate=g=>({...g,creator_name:g.white_is_anonymous?'Anon':names[g.white_id]||'Игрок',creator_rating:g.white_is_anonymous?null:ratingRows[g.white_id]?.[g.speed]??null});
    if(custom.data)setCustomGames(custom.data.map(decorate));
    if(live.data)setLiveGames(live.data.map(decorate));
  }
  useEffect(()=>{if(access!=='ready')return;refreshGames();const id=setInterval(refreshGames,10000);return()=>clearInterval(id)},[access]);
  const filteredGames=customGames.filter(g=>(filterSpeed==='all'||g.speed===filterSpeed)&&(filterTime==='all'||g.time_control===filterTime)&&(filterPassword==='all'||(filterPassword==='protected'?!!g.has_password:!g.has_password)));
  const mapList=[CLASSIC_MAP,...savedMaps];
  const chosenMap=mapList.find(m=>m.id===mapId)||CLASSIC_MAP;
  async function createCustom(){
    setBusy(true);setError('');
    try{
      if(chosenMap.width!==8||chosenMap.height!==8)throw new Error('Онлайн-движок пока поддерживает пользовательские карты 8×8. Карты другого размера можно будет добавить после подключения движка шахматных вариантов.');
      const kings=Object.values(chosenMap.board||{}).filter(p=>p.type==='k');
      if(kings.filter(p=>p.color==='w').length!==1||kings.filter(p=>p.color==='b').length!==1)throw new Error('На карте должен быть ровно один белый и один чёрный король.');
      const identity=await ensureIdentity();
      if(rated&&identity.is_anonymous)throw new Error('Для рейтинговой партии нужно войти в зарегистрированный аккаунт.');
      const passwordDigest=await digest(password);
      const {data,error:e}=await supabase.rpc('create_custom_online_game',{
        p_speed:speed,p_time_control:timeControl,p_rated:rated,p_is_public:true,p_password_digest:passwordDigest,
        p_map_data:chosenMap,p_board_name:chosenMap.name,p_board_width:chosenMap.width,p_board_height:chosenMap.height,
        p_special_rules:{}
      });
      if(e)throw e;
      setGameId(data);setSpectator(false);
    }catch(e){setError(e.message||'Не удалось создать партию.')}
    finally{setBusy(false)}
  }
  async function joinCustom(g){
    setBusy(true);setError('');
    try{
      await ensureIdentity();
      const passwordDigest=await digest(joinPassword);
      const {data,error:e}=await supabase.rpc('join_custom_online_game',{p_game_id:g.id,p_password_digest:passwordDigest});
      if(e)throw e;
      setGameId(data);setSpectator(false);setSelectedGame(null);setJoinPassword('');
    }catch(e){setError(e.message||'Не удалось присоединиться.')}
    finally{setBusy(false)}
  }
  async function openSpectator(g){
    setGameId(g.id);setSpectator(true);
  }

  if(gameId)return <OnlineMatch gameId={gameId} spectator={spectator} onBack={()=>{setGameId('');setSpectator(false);refreshGames()}}/>;
  if(access==='checking')return <main className="app-shell"><section className="online-screen"><button className="online-back" onClick={onBack}><ArrowLeft/> НАЗАД</button><p>Проверяем подключение и версию…</p></section></main>;
  if(access!=='ready')return <main className="app-shell"><section className="online-screen"><button className="online-back" onClick={onBack}><ArrowLeft/> НАЗАД</button><div className="online-gate"><Swords size={32}/><h2>{access==='offline'?'НЕТ ПОДКЛЮЧЕНИЯ К ИНТЕРНЕТУ':access==='outdated'?'НУЖНО ОБНОВИТЬ ИГРУ':'ОНЛАЙН НЕДОСТУПЕН'}</h2><p>{access==='offline'?'Подключитесь к интернету, чтобы искать соперников и подключаться к партиям.':access==='outdated'?'Версия игры на устройстве не совпадает с серверной. Обновите Chess Chaos перед входом в онлайн.':'Не удалось проверить версию. Проверьте подключение и попробуйте ещё раз.'}</p>{access==='outdated'?<button className="online-primary" onClick={onRequestUpdate}>ОБНОВИТЬ ИГРУ</button>:<button className="online-primary" onClick={()=>window.location.reload()}><RefreshCw size={15}/> ПОВТОРИТЬ ПРОВЕРКУ</button>}</div></section></main>;

  return <main className="app-shell"><section className="online-screen">
    <header className="online-header"><button className="online-back" onClick={onBack}><ArrowLeft size={16}/> НАЗАД</button><div><b>CHESS CHAOS / ONLINE</b><small>СЕТЕВАЯ ИГРА</small></div><span className="online-version">v{remoteVersion}</span><AuthControls/></header>
    <nav className="online-tabs">
      <button className={tab==='random'?'active':''} onClick={()=>setTab('random')}><Search/>СЛУЧАЙНО</button>
      <button className={tab==='custom'?'active':''} onClick={()=>{setTab('custom');refreshGames()}}><Swords/>ЗАОЧНЫЕ</button>
      <button className={tab==='spectate'?'active':''} onClick={()=>{setTab('spectate');refreshGames()}}><Eye/>ПРОСМОТР</button>
      <button className={tab==='tournaments'?'active':''} onClick={()=>setTab('tournaments')}><Trophy/>ТУРНИРЫ</button>
    </nav>
    {tab==='random'&&<div className="online-panel">
      <div className="online-section-kicker">01 / MATCHMAKING</div><h2>Найди соперника.</h2><p>Классические шахматы. Стороны определяются случайно.</p>
      <div className="online-speed-row">{Object.keys(CONTROLS).map(key=><button key={key} className={speed===key?'active':''} onClick={()=>{setSpeed(key);setTimeControl(CONTROLS[key][0])}}>{LABELS[key]}</button>)}</div>
      <div className="online-time-grid">{CONTROLS[speed].map(t=><button key={t} className={timeControl===t?'active':''} onClick={()=>setTimeControl(t)}><Clock3 size={15}/><b>{t}</b></button>)}</div>
      <div className="online-rating-note"><span>РЕЙТИНГ</span><b>{user?.is_anonymous?'Без рейтинга':user?'Учитывается':'После входа в аккаунт'}</b><small>Гости играют примерно в диапазоне 300–600 ELO.</small></div>
      {queueing?<div className="online-searching"><i/><b>ИЩЕМ СОПЕРНИКА</b><small>{LABELS[speed]} · {timeControl}</small><button onClick={cancelSearch}>ОТМЕНИТЬ ПОИСК</button></div>:<button className="online-primary" disabled={busy} onClick={findOpponent}>{busy?'ПОДКЛЮЧАЕМСЯ…':'НАЙТИ СОПЕРНИКА'} <Search size={16}/></button>}
    </div>}
    {tab==='custom'&&<div className="online-panel online-custom-panel">
      <div className="online-section-kicker">02 / CUSTOM MATCHES</div><h2>Заочные партии.</h2>
      <div className="online-subtabs"><button className={!selectedGame?'active':''} onClick={()=>setSelectedGame(null)}>НАЙТИ</button><button onClick={()=>setSelectedGame({create:true})}>СОЗДАТЬ</button></div>
      {selectedGame?.create?<div className="online-create-form">
        <label>КАРТА<select value={mapId} onChange={e=>setMapId(e.target.value)}>{mapList.map(m=><option key={m.id} value={m.id}>{m.name} · {m.width}×{m.height}</option>)}</select></label>
        <label>КОНТРОЛЬ ВРЕМЕНИ<select value={speed} onChange={e=>{setSpeed(e.target.value);setTimeControl(CONTROLS[e.target.value][0])}}>{Object.keys(CONTROLS).map(k=><option key={k} value={k}>{LABELS[k]}</option>)}</select><select value={timeControl} onChange={e=>setTimeControl(e.target.value)}>{CONTROLS[speed].map(t=><option key={t}>{t}</option>)}</select></label>
        <label className="online-check"><input type="checkbox" checked={rated} onChange={e=>setRated(e.target.checked)}/> РЕЙТИНГОВАЯ ПАРТИЯ</label>
        <label>ПАРОЛЬ ДЛЯ ДРУГА<input type="password" value={password} onChange={e=>setPassword(e.target.value)} maxLength={64} placeholder="Необязательно"/></label>
        <div className="online-rule-note">Дополнительные правила появятся здесь. Сейчас используются стандартные шахматные правила.</div>
        <button className="online-primary" onClick={createCustom} disabled={busy}>{busy?'СОЗДАЁМ…':'СОЗДАТЬ ПАРТИЮ'}</button>
      </div>:<><div className="online-filters"><select value={filterSpeed} onChange={e=>setFilterSpeed(e.target.value)}><option value="all">Любой режим</option>{Object.keys(CONTROLS).map(k=><option key={k} value={k}>{LABELS[k]}</option>)}</select><select value={filterTime} onChange={e=>setFilterTime(e.target.value)}><option value="all">Любое время</option>{Object.values(CONTROLS).flat().map(t=><option key={t}>{t}</option>)}</select><select value={filterPassword} onChange={e=>setFilterPassword(e.target.value)}><option value="all">Любой доступ</option><option value="open">Без пароля</option><option value="protected">С паролем</option></select></div>
        <div className="online-game-list">{filteredGames.length?filteredGames.map(g=><button key={g.id} className="online-game-card" onClick={()=>setSelectedGame(g)}><b>{g.board_name}</b><span>{g.creator_name||'Игрок'} · {g.creator_rating===null?'без ELO':g.creator_rating+' ELO'}</span><span>{LABELS[g.speed]} · {g.time_control} · {g.board_width}×{g.board_height}</span><small>{g.rated?'РЕЙТИНГОВАЯ':'ДРУЖЕСКАЯ'} {g.has_password?' · 🔒 ПАРОЛЬ':''}</small></button>):<div className="online-empty">Пока нет ожидающих партий.</div>}</div></>}
      {selectedGame&&!selectedGame.create&&<div className="online-preview">
        <button className="online-close" onClick={()=>setSelectedGame(null)}><X size={15}/></button><b>{selectedGame.board_name}</b><p>{selectedGame.creator_name||'Игрок'} · {selectedGame.creator_rating===null?'без ELO':selectedGame.creator_rating+' ELO'}</p><p>{selectedGame.board_width}×{selectedGame.board_height} · {LABELS[selectedGame.speed]} · {selectedGame.time_control}</p><small>{selectedGame.rated?'Рейтинговая партия':'Дружеская партия'} · {selectedGame.has_password?'Защищена паролем':'Без пароля'}</small>
        {selectedGame.map_data?.board&&<div className="online-preview-board">{Array.from({length:8},(_,ri)=>Array.from({length:8},(_,fi)=>{const square=String.fromCharCode(97+fi)+(8-ri),piece=selectedGame.map_data.board[square];return <span key={square} className={(ri+fi)%2?'dark':'light'}>{piece&&<PieceIcon color={piece.color} type={piece.type} size="85%"/>}</span>}))}</div>}
        {selectedGame.has_password&&<input type="password" value={joinPassword} onChange={e=>setJoinPassword(e.target.value)} placeholder="Пароль партии"/>}
        <button className="online-primary" onClick={()=>joinCustom(selectedGame)} disabled={busy}>{busy?'ПОДКЛЮЧАЕМСЯ…':'ПРИНЯТЬ ПАРТИЮ'}</button>
      </div>}
    </div>}
    {tab==='spectate'&&<div className="online-panel"><div className="online-section-kicker">03 / LIVE GAMES</div><h2>Смотри партии.</h2><div className="online-game-list">{liveGames.length?liveGames.map(g=><button key={g.id} className="online-game-card" onClick={()=>openSpectator(g)}><b>{g.board_name||'Классическая'} · {g.speed.toUpperCase()}</b><span>{g.creator_name||'Игрок'} · {g.creator_rating===null?'без ELO':g.creator_rating+' ELO'}</span><span>{g.time_control} · {g.is_custom?'ПОЛЬЗОВАТЕЛЬСКАЯ КАРТА':'КЛАССИКА'}</span><small>{g.rated?'РЕЙТИНГОВАЯ':'ДРУЖЕСКАЯ'} · LIVE</small></button>):<div className="online-empty">Сейчас нет публичных активных партий.</div>}</div></div>}
    {tab==='tournaments'&&<div className="online-panel online-coming"><Trophy size={38}/><div className="online-section-kicker">04 / COMPETITIVE</div><h2>Турниры.</h2><p>Раздел в разработке. Здесь появятся сетки, расписание и таблицы лидеров.</p><span>COMING SOON</span></div>}
    {error&&<div className="online-error">{error}</div>}
    <footer className="online-footer">ГОСТЬ ИГРАЕТ КАК ANON · РЕЙТИНГ ДОСТУПЕН ПОСЛЕ РЕГИСТРАЦИИ</footer>
  </section></main>;
}
+[...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,'0')).join('');
};
const formatTime = ms => {
  const total=Math.max(0,Math.ceil(ms/1000));
  return Math.floor(total/60)+':'+String(total%60).padStart(2,'0');
};
const getLocalWorkerVersion = async () => {
  const registration = await navigator.serviceWorker?.getRegistration();
  const target = navigator.serviceWorker?.controller || registration?.active;
  if (!target) return APP_VERSION;
  return new Promise(resolve => {
    const channel=new MessageChannel();
    const timeout=setTimeout(()=>{channel.port1.close();resolve(APP_VERSION)},1200);
    channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();resolve(e.data?.version||APP_VERSION)};
    target.postMessage({type:'GET_APP_VERSION'},[channel.port2]);
  });
};

function OnlineMatch({ gameId, onBack, spectator=false }) {
  const [game,setGame]=useState(null);
  const [players,setPlayers]=useState({});
  const [ratings,setRatings]=useState({});
  const [selected,setSelected]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [chat,setChat]=useState([]);
  const [message,setMessage]=useState('');
  const [clockNow,setClockNow]=useState(Date.now());
  const [ratingChange,setRatingChange]=useState(null);
  const [analysis,setAnalysis]=useState([]);
  const [analyzing,setAnalyzing]=useState(false);
  const channelRef=useRef(null);
  const timeoutSent=useRef(false);
  const [user,setUser]=useState(null);

  useEffect(()=>{
    let active=true;
    supabase.auth.getUser().then(({data})=>{if(active)setUser(data.user||null)});
    supabase.from('online_games').select('*').eq('id',gameId).single().then(({data,error:e})=>{
      if(!active)return;
      if(e)setError(e.message); else setGame(data);
    });
    const channel=supabase.channel('online-game-'+gameId)
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'online_games',filter:'id=eq.'+gameId},payload=>setGame(payload.new))
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'online_chat',filter:'game_id=eq.'+gameId},payload=>setChat(old=>[...old,payload.new]))
      .subscribe();
    channelRef.current=channel;
    supabase.from('online_chat').select('*').eq('game_id',gameId).order('created_at',{ascending:true}).limit(80)
      .then(({data})=>{if(active&&data)setChat(data)});
    const timer=setInterval(()=>setClockNow(Date.now()),250);
    return ()=>{active=false;clearInterval(timer);supabase.removeChannel(channel)};
  },[gameId]);

  useEffect(()=>{
    const ids=[...new Set(chat.map(item=>item.user_id).filter(Boolean))];
    if(!ids.length)return;
    supabase.from('profiles').select('id,username').in('id',ids).then(({data})=>{
      if(!data)return;
      setPlayers(old=>({...old,...Object.fromEntries(data.map(p=>[p.id,p]))}));
    });
  },[chat]);
  useEffect(()=>{
    if(!game)return;
    const ids=[game.white_id,game.black_id].filter(Boolean);
    supabase.from('profiles').select('id,username,avatar').in('id',ids).then(({data})=>{
      const next={};(data||[]).forEach(p=>next[p.id]=p);setPlayers(old=>({...old,...next}));
    });
    supabase.from('player_ratings').select('*').in('user_id',ids).then(({data})=>{
      const next={};(data||[]).forEach(p=>next[p.user_id]=p);setRatings(next);
    });
  },[game?.white_id,game?.black_id,game?.speed]);

  const fen = useMemo(()=>{
    if(!game)return new Chess().fen();
    if(game.moves?.length)return game.fen;
    if(game.is_custom&&game.map_data)return getFenFromMap(game.map_data);
    return game.fen||game.initial_fen;
  },[game]);
  const chess = useMemo(()=>{try{return new Chess(fen)}catch{return new Chess()}},[fen]);
  const isWhite=game&&user&&game.white_id===user.id;
  const isBlack=game&&user&&game.black_id===user.id;
  const myTurn=!spectator&&game?.status==='active'&&((isWhite&&chess.turn()==='w')||(isBlack&&chess.turn()==='b'));
  const whiteElapsed=game&&chess.turn()==='w'&&game.status==='active'?Math.max(0,clockNow-new Date(game.turn_started_at).getTime()):0;
  const blackElapsed=game&&chess.turn()==='b'&&game.status==='active'?Math.max(0,clockNow-new Date(game.turn_started_at).getTime()):0;
  const whiteClock=Math.max(0,(game?.white_ms||0)-whiteElapsed);
  const blackClock=Math.max(0,(game?.black_ms||0)-blackElapsed);
  const speedKey=game?.speed||'blitz';
  const displayName=id=>!id?'Ожидание':game?.[id===game.white_id?'white_is_anonymous':'black_is_anonymous']?'Anon':players[id]?.username||'Игрок';
  const orientation=spectator||isWhite||(!isWhite&&!isBlack)?'white':'black';

  useEffect(()=>{
    if(!game||game.status!=='active'||spectator||timeoutSent.current)return;
    const activeClock=chess.turn()==='w'?whiteClock:blackClock;
    if(!isWhite&&!isBlack||activeClock>0)return;
    timeoutSent.current=true;
    supabase.functions.invoke('online-move',{body:{action:'timeout',gameId}}).then(({error:e})=>{
      if(e)setError(e.message);
    });
  },[whiteClock,blackClock,game?.status,spectator,isWhite,isBlack,gameId]);

  async function playMove(from,to){
    if(!myTurn||busy)return;
    const candidates=chess.moves({square:from,verbose:true}).filter(m=>m.to===to);
    if(!candidates.length)return;
    const promotion=candidates.some(m=>m.promotion)?'q':undefined;
    setBusy(true);setError('');
    const {data,error:e}=await supabase.functions.invoke('online-move',{
      body:{action:'move',gameId,move:{from,to,...(promotion?{promotion}:{})}}
    });
    if(e){let message=e.message;try{const payload=await e.context?.json();if(payload?.error)message=payload.error}catch{}setError(message)}
    else if(data?.game){setGame(data.game);if(data.ratingChange)setRatingChange(data.ratingChange)}
    setBusy(false);setSelected(null);
  }
  function clickSquare(square){
    if(!myTurn||busy)return;
    if(selected&&chess.moves({square:selected,verbose:true}).some(m=>m.to===square)){playMove(selected,square);return}
    const piece=chess.get(square);
    if(piece&&piece.color===chess.turn())setSelected(square);else setSelected(null);
  }
  async function resign(){
    if(!game||game.status!=='active'||(!isWhite&&!isBlack))return;
    if(!window.confirm('Сдаться в этой партии?'))return;
    setBusy(true);
    const {data,error:e}=await supabase.functions.invoke('online-move',{body:{action:'resign',gameId}});
    if(e)setError(e.message);else if(data?.game){setGame(data.game);setRatingChange(data.ratingChange)}
    setBusy(false);
  }
  async function analyzeFinishedGame(){
    if(!game||game.status!=='finished'||!game.moves?.length||analyzing)return;
    setAnalyzing(true);setAnalysis([]);setError('');
    const initialFen=game.is_custom&&game.map_data?getFenFromMap(game.map_data):game.initial_fen;
    const history=game.moves;
    let worker;
    try{
      const results=await new Promise((resolve,reject)=>{
        worker=new Worker(import.meta.env.BASE_URL+'stockfish-19-lite-single.js');
        let stage='init',index=0,beforeScore=0,afterScore=0,bestMove='',timer;
        const output=[];
        const cleanup=()=>{clearTimeout(timer);worker?.terminate();worker=null};
        const fail=message=>{cleanup();reject(new Error(message))};
        const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>fail('Stockfish не ответил вовремя.'),45000)};
        const startBefore=()=>{
          if(index>=history.length){cleanup();resolve(output);return}
          stage='before';beforeScore=0;afterScore=0;bestMove='';
          const beforeFen=index===0?initialFen:history[index-1].fen;
          worker.postMessage('position fen '+beforeFen);worker.postMessage('go depth 12');arm();
        };
        worker.onmessage=event=>{
          const line=String(event.data);
          if(line==='uciok'){worker.postMessage('isready');arm();return}
          if(line==='readyok'&&stage==='init'){startBefore();return}
          const score=line.match(/score (cp|mate) (-?\d+)/);
          if(score){const n=Number(score[2]);const value=score[1]==='mate'?(n>0?100000:-100000):n;if(stage==='before')beforeScore=value;else if(stage==='after')afterScore=value}
          if(line.startsWith('bestmove')){
            const move=line.split(/\s+/)[1]||'';
            if(stage==='before'){
              bestMove=move;stage='after';worker.postMessage('position fen '+history[index].fen);worker.postMessage('go depth 12');arm();return;
            }
            if(stage==='after'){
              const item=history[index],expected=item.from+item.to+(item.promotion||''),loss=Math.max(0,beforeScore+afterScore);
              let quality='blunder';
              if(bestMove===expected&&loss<=15)quality='best';
              else if(loss<=35)quality='good';
              else if(loss<=75)quality='inaccuracy';
              else if(loss<=150)quality='mistake';
              output.push({san:item.san,color:item.color,loss,quality,index});
              setAnalysis(output.slice());
              index++;startBefore();
            }
          }
        };
        worker.onerror=()=>fail('Не удалось запустить Stockfish для анализа.');
        worker.postMessage('uci');arm();
      });
      setAnalysis(results);
    }catch(e){setError(e.message||'Ошибка анализа партии.')}
    finally{worker?.terminate();setAnalyzing(false)}
  }
  async function sendChat(e){
    e.preventDefault();
    const clean=message.trim().slice(0,500);
    if(!clean||!user||user.is_anonymous)return;
    const {error:e2}=await supabase.from('online_chat').insert({game_id:gameId,user_id:user.id,message:clean});
    if(e2)setError(e2.message);else setMessage('');
  }

  if(!game)return <section className="online-match"><button className="online-back" onClick={onBack}><ArrowLeft/> НАЗАД</button><p>{error||'Загружаем партию…'}</p></section>;
  const files=orientation==='white'?['a','b','c','d','e','f','g','h']:['h','g','f','e','d','c','b','a'];
  const ranks=orientation==='white'?[8,7,6,5,4,3,2,1]:[1,2,3,4,5,6,7,8];
  const legal=selected?chess.moves({square:selected,verbose:true}).map(m=>m.to):[];
  const myRating=ratings[user?.id]?.[speedKey];
  return <section className="online-match">
    <div className="online-match-head"><button className="online-back" onClick={onBack}><ArrowLeft size={16}/> НАЗАД</button><span>{game.is_custom?game.board_name:'КЛАССИЧЕСКАЯ ПАРТИЯ'} · {timeLabel(game.time_control)}</span><span className={'online-live-state '+game.status}>{game.status==='active'?'LIVE':game.status==='finished'?'ЗАВЕРШЕНА':'ОЖИДАНИЕ'}</span></div>
    <div className="online-players">
      {(orientation==='white'?['black','white']:['white','black']).map(color=>{
        const id=color==='white'?game.white_id:game.black_id,anonymous=color==='white'?game.white_is_anonymous:game.black_is_anonymous;
        const clock=color==='white'?whiteClock:blackClock;
        return <div key={color} className="online-player"><span className="online-avatar">{color==='white'?'♔':'♚'}</span><span><b>{displayName(id)}</b><small>{anonymous?'Без рейтинга':ratings[id]?.[speedKey]??'—'} ELO</small></span><strong className={chess.turn()===(color==='white'?'w':'b')&&game.status==='active'?'clock-running':''}>{formatTime(clock)}</strong></div>;
      })}
    </div>
    <div className="online-board-wrap"><div className="online-board">{ranks.map((rank,ri)=>files.map((file,fi)=>{
      const square=file+rank,piece=chess.get(square),light=(ri+fi)%2===0;
      return <button key={square} className={'online-square '+(light?'light':'dark')+(selected===square?' selected':'')+(legal.includes(square)?' legal':'')} onClick={()=>clickSquare(square)} disabled={!myTurn||busy}>
        {fi===0&&<small>{rank}</small>}{ri===7&&<small className="file">{file}</small>}
        {piece&&<PieceIcon color={piece.color} type={piece.type} size="86%"/>}
        {legal.includes(square)&&<i/>}
      </button>;
    }))}</div></div>
    {game.status==='finished'&&<div className="online-result">{game.winner==='draw'?'НИЧЬЯ':game.winner==='white'?'ПОБЕДА БЕЛЫХ':'ПОБЕДА ЧЁРНЫХ'} · {game.result_reason||'ИТОГ'}{ratingChange&&<small> ELO: {JSON.stringify(ratingChange)}</small>}</div>}
    {game.status==='finished'&&<div className="online-postgame"><button onClick={analyzeFinishedGame} disabled={analyzing||!game.moves?.length}>{analyzing?'АНАЛИЗИРУЕМ…':'АНАЛИЗ ВСЕХ ХОДОВ · STOCKFISH'}</button>{analysis.map((a,i)=><span key={i} className={'online-analysis-'+a.quality}>{i+1}. {a.san} · {a.quality.toUpperCase()} · {a.loss} cp</span>)}</div>}
    {error&&<div className="online-error">{error}</div>}
    <div className="online-match-actions">{!spectator&&game.status==='active'&&(isWhite||isBlack)&&<button onClick={resign} disabled={busy}><Flag size={14}/> СДАТЬСЯ</button>}<span>{game.moves?.length||0} ПОЛУХОДОВ</span></div>
    <div className="online-chat">
      <div className="online-chat-title"><MessageCircle size={14}/> ЧАТ ПАРТИИ</div>
      <div className="online-chat-messages">{chat.map(item=><p key={item.id}><b>{players[item.user_id]?.username||'Игрок'}</b> {item.message}</p>)}</div>
      {user&&!user.is_anonymous?<form onSubmit={sendChat}><input value={message} onChange={e=>setMessage(e.target.value)} maxLength={500} placeholder="Сообщение…"/><button disabled={!message.trim()}>ОТПРАВИТЬ</button></form>:<small>Чат доступен зарегистрированным игрокам.</small>}
    </div>
  </section>;
}

export default function OnlineLobby({onBack,onRequestUpdate,savedMaps:mapsProp=[]}) {
  const [tab,setTab]=useState('random');
  const [speed,setSpeed]=useState('blitz');
  const [timeControl,setTimeControl]=useState('5+0');
  const [queueing,setQueueing]=useState(false);
  const [searchStartedAt,setSearchStartedAt]=useState(0);
  const [gameId,setGameId]=useState('');
  const [spectator,setSpectator]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [access,setAccess]=useState('checking');
  const [remoteVersion,setRemoteVersion]=useState('');
  const [customGames,setCustomGames]=useState([]);
  const [liveGames,setLiveGames]=useState([]);
  const [savedMaps,setSavedMaps]=useState(mapsProp.length?mapsProp:readSavedMaps());
  const [mapId,setMapId]=useState('classic');
  const [rated,setRated]=useState(true);
  const [password,setPassword]=useState('');
  const [joinPassword,setJoinPassword]=useState('');
  const [selectedGame,setSelectedGame]=useState(null);
  const [filterSpeed,setFilterSpeed]=useState('all');
  const [filterTime,setFilterTime]=useState('all');
  const [filterPassword,setFilterPassword]=useState('all');
  const [searchTerm,setSearchTerm]=useState('');
  const [filterRules,setFilterRules]=useState('all');
  const [customPage,setCustomPage]=useState(0);
  const [user,setUser]=useState(null);

  useEffect(()=>{
    let alive=true;
    const check=async()=>{
      if(!navigator.onLine){if(alive)setAccess('offline');return}
      try{
        const local=await getLocalWorkerVersion();
        const response=await fetch(import.meta.env.BASE_URL+'version.json?online-check='+Date.now(),{cache:'no-store'});
        if(!response.ok)throw new Error('Не удалось проверить версию приложения.');
        const remote=await response.json();
        if(!alive)return;
        setRemoteVersion(remote.version||'');
        const parts=v=>String(v||'0').split('.').map(Number);
        const compare=(a,b)=>{for(let i=0;i<Math.max(parts(a).length,parts(b).length);i++){const d=(parts(a)[i]||0)-(parts(b)[i]||0);if(d)return d}return 0};
        if(compare(local,remote.version)<0)setAccess('outdated');
        else setAccess('ready');
      }catch(e){if(alive)setAccess(navigator.onLine?'error':'offline')}
    };
    check();
    const online=()=>check(),offline=()=>setAccess('offline');
    window.addEventListener('online',online);window.addEventListener('offline',offline);
    return()=>{alive=false;window.removeEventListener('online',online);window.removeEventListener('offline',offline)};
  },[]);

  useEffect(()=>{
    supabase.auth.getUser().then(({data})=>setUser(data.user||null));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>setUser(session?.user||null));
    return()=>subscription.unsubscribe();
  },[]);

  async function ensureIdentity(){
    const {data:{session}}=await supabase.auth.getSession();
    if(session?.user){setUser(session.user);return session.user}
    const {data,error:e}=await supabase.auth.signInAnonymously();
    if(e)throw new Error('Не удалось создать гостевую сессию. Проверьте, включены ли Anonymous Sign-Ins в Supabase: '+e.message);
    setUser(data.user);return data.user;
  }
  async function findOpponent(){
    setBusy(true);setError('');
    try{
      await ensureIdentity();
      const {data,error:e}=await supabase.rpc('find_random_match',{p_speed:speed,p_time_control:timeControl});
      if(e)throw e;
      const result=Array.isArray(data)?data[0]:data;
      if(result?.matched&&result.game_id){setGameId(result.game_id);setQueueing(false)}
      else {setSearchStartedAt(Date.now());setQueueing(true)}
    }catch(e){setError(e.message||'Не удалось начать поиск.')}
    finally{setBusy(false)}
  }
  useEffect(()=>{
    if(!queueing)return;
    let active=true,timeout;
    const poll=async()=>{
      const {data,error:e}=await supabase.rpc('get_my_queue_status');
      if(!active)return;
      if(e){setError(e.message);setQueueing(false);return}
      const status=Array.isArray(data)?data[0]:data;
      if(status?.status==='matched'&&status.game_id){setGameId(status.game_id);setQueueing(false);return}
      if(!status?.status&&searchStartedAt&&Date.now()-searchStartedAt>95000){setQueueing(false);setError('Соперник не найден. Попробуй начать поиск ещё раз.');return}
      timeout=setTimeout(poll,2200);
    };
    timeout=setTimeout(poll,1800);
    return()=>{active=false;clearTimeout(timeout)};
  },[queueing,searchStartedAt]);
  useEffect(()=>()=>{supabase.auth.getSession().then(({data})=>{if(data.session)supabase.rpc('cancel_random_queue')})},[]);
  async function cancelSearch(){
    await supabase.rpc('cancel_random_queue');setQueueing(false);
  }
  async function refreshGames(){
    const [custom,live]=await Promise.all([
      supabase.from('online_games').select('*').eq('is_custom',true).eq('status','waiting').eq('is_public',true).order('created_at',{ascending:false}).limit(40),
      supabase.from('online_games').select('*').eq('status','active').eq('is_public',true).order('created_at',{ascending:false}).limit(40)
    ]);
    const all=[...(custom.data||[]),...(live.data||[])];
    const ids=[...new Set(all.flatMap(g=>[g.white_id,g.black_id]).filter(Boolean))];
    const [profilesResult,ratingsResult]=ids.length?await Promise.all([
      supabase.from('profiles').select('id,username').in('id',ids),
      supabase.from('player_ratings').select('user_id,bullet,blitz,rapid').in('user_id',ids)
    ]):[{data:[]},{data:[]}];
    const names=Object.fromEntries((profilesResult.data||[]).map(p=>[p.id,p.username]));
    const ratingRows=Object.fromEntries((ratingsResult.data||[]).map(p=>[p.user_id,p]));
    const decorate=g=>({...g,white_name:g.white_is_anonymous?'Anon':names[g.white_id]||'Игрок',black_name:g.black_id?(g.black_is_anonymous?'Anon':names[g.black_id]||'Игрок'):'Ожидание',white_rating:g.white_is_anonymous?null:ratingRows[g.white_id]?.[g.speed]??null,black_rating:g.black_is_anonymous?null:ratingRows[g.black_id]?.[g.speed]??null,creator_name:g.white_is_anonymous?'Anon':names[g.white_id]||'Игрок',creator_rating:g.white_is_anonymous?null:ratingRows[g.white_id]?.[g.speed]??null});
    if(custom.data)setCustomGames(custom.data.map(decorate));
    if(live.data)setLiveGames(live.data.map(decorate));
  }
  useEffect(()=>{if(access!=='ready')return;refreshGames();const id=setInterval(refreshGames,10000);return()=>clearInterval(id)},[access]);
  const filteredGames=customGames.filter(g=>(filterSpeed==='all'||g.speed===filterSpeed)&&(filterTime==='all'||g.time_control===filterTime)&&(filterPassword==='all'||(filterPassword==='protected'?!!g.has_password:!g.has_password))&&(filterRules==='all'||!Object.keys(g.special_rules||{}).length)&&(!searchTerm||String(g.board_name||'').toLowerCase().includes(searchTerm.toLowerCase())||String(g.creator_name||'').toLowerCase().includes(searchTerm.toLowerCase())));
  const visibleCustomGames=filteredGames.slice(customPage*5,customPage*5+5);
  useEffect(()=>setCustomPage(0),[filterSpeed,filterTime,filterPassword,filterRules,searchTerm]);
  const mapList=[CLASSIC_MAP,...savedMaps];
  const chosenMap=mapList.find(m=>m.id===mapId)||CLASSIC_MAP;
  async function createCustom(){
    setBusy(true);setError('');
    try{
      if(chosenMap.width!==8||chosenMap.height!==8)throw new Error('Онлайн-движок пока поддерживает пользовательские карты 8×8. Карты другого размера можно будет добавить после подключения движка шахматных вариантов.');
      const kings=Object.values(chosenMap.board||{}).filter(p=>p.type==='k');
      if(kings.filter(p=>p.color==='w').length!==1||kings.filter(p=>p.color==='b').length!==1)throw new Error('На карте должен быть ровно один белый и один чёрный король.');
      const identity=await ensureIdentity();
      if(rated&&identity.is_anonymous)throw new Error('Для рейтинговой партии нужно войти в зарегистрированный аккаунт.');
      const passwordDigest=await digest(password);
      const {data,error:e}=await supabase.rpc('create_custom_online_game',{
        p_speed:speed,p_time_control:timeControl,p_rated:rated,p_is_public:true,p_password_digest:passwordDigest,
        p_map_data:chosenMap,p_board_name:chosenMap.name,p_board_width:chosenMap.width,p_board_height:chosenMap.height,
        p_special_rules:{}
      });
      if(e)throw e;
      setGameId(data);setSpectator(false);
    }catch(e){setError(e.message||'Не удалось создать партию.')}
    finally{setBusy(false)}
  }
  async function joinCustom(g){
    setBusy(true);setError('');
    try{
      await ensureIdentity();
      const passwordDigest=await digest(joinPassword);
      const {data,error:e}=await supabase.rpc('join_custom_online_game',{p_game_id:g.id,p_password_digest:passwordDigest});
      if(e)throw e;
      setGameId(data);setSpectator(false);setSelectedGame(null);setJoinPassword('');
    }catch(e){setError(e.message||'Не удалось присоединиться.')}
    finally{setBusy(false)}
  }
  async function openSpectator(g){
    setGameId(g.id);setSpectator(true);
  }

  if(gameId)return <OnlineMatch gameId={gameId} spectator={spectator} onBack={()=>{setGameId('');setSpectator(false);refreshGames()}}/>;
  if(access==='checking')return <main className="app-shell"><section className="online-screen"><button className="online-back" onClick={onBack}><ArrowLeft/> НАЗАД</button><p>Проверяем подключение и версию…</p></section></main>;
  if(access!=='ready')return <main className="app-shell"><section className="online-screen"><button className="online-back" onClick={onBack}><ArrowLeft/> НАЗАД</button><div className="online-gate"><Swords size={32}/><h2>{access==='offline'?'НЕТ ПОДКЛЮЧЕНИЯ К ИНТЕРНЕТУ':access==='outdated'?'НУЖНО ОБНОВИТЬ ИГРУ':'ОНЛАЙН НЕДОСТУПЕН'}</h2><p>{access==='offline'?'Подключитесь к интернету, чтобы искать соперников и подключаться к партиям.':access==='outdated'?'Версия игры на устройстве не совпадает с серверной. Обновите Chess Chaos перед входом в онлайн.':'Не удалось проверить версию. Проверьте подключение и попробуйте ещё раз.'}</p>{access==='outdated'?<button className="online-primary" onClick={onRequestUpdate}>ОБНОВИТЬ ИГРУ</button>:<button className="online-primary" onClick={()=>window.location.reload()}><RefreshCw size={15}/> ПОВТОРИТЬ ПРОВЕРКУ</button>}</div></section></main>;

  return <main className="app-shell"><section className="online-screen">
    <header className="online-header"><button className="online-back" onClick={onBack}><ArrowLeft size={16}/> НАЗАД</button><div><b>CHESS CHAOS / ONLINE</b><small>СЕТЕВАЯ ИГРА</small></div><span className="online-version">v{remoteVersion}</span><AuthControls/></header>
    <nav className="online-tabs">
      <button className={tab==='random'?'active':''} onClick={()=>setTab('random')}><Search/>СЛУЧАЙНО</button>
      <button className={tab==='custom'?'active':''} onClick={()=>{setTab('custom');refreshGames()}}><Swords/>ЗАОЧНЫЕ</button>
      <button className={tab==='spectate'?'active':''} onClick={()=>{setTab('spectate');refreshGames()}}><Eye/>ПРОСМОТР</button>
      <button className={tab==='tournaments'?'active':''} onClick={()=>setTab('tournaments')}><Trophy/>ТУРНИРЫ</button>
    </nav>
    {tab==='random'&&<div className="online-panel">
      <div className="online-section-kicker">01 / MATCHMAKING</div><h2>Найди соперника.</h2><p>Классические шахматы. Стороны определяются случайно.</p>
      <div className="online-speed-row">{Object.keys(CONTROLS).map(key=><button key={key} className={speed===key?'active':''} onClick={()=>{setSpeed(key);setTimeControl(CONTROLS[key][0])}}>{LABELS[key]}</button>)}</div>
      <div className="online-time-grid">{CONTROLS[speed].map(t=><button key={t} className={timeControl===t?'active':''} onClick={()=>setTimeControl(t)}><Clock3 size={15}/><b>{timeLabel(t)}</b></button>)}</div>
      <div className="online-rating-note"><span>РЕЙТИНГ</span><b>{user?.is_anonymous?'Без рейтинга':user?'Учитывается':'После входа в аккаунт'}</b><small>Гости играют примерно в диапазоне 300–600 ELO.</small></div>
      {queueing?<div className="online-searching"><i/><b>ИЩЕМ СОПЕРНИКА</b><small>{LABELS[speed]} · {timeControl}</small><button onClick={cancelSearch}>ОТМЕНИТЬ ПОИСК</button></div>:<button className="online-primary" disabled={busy} onClick={findOpponent}>{busy?'ПОДКЛЮЧАЕМСЯ…':'НАЙТИ СОПЕРНИКА'} <Search size={16}/></button>}
    </div>}
    {tab==='custom'&&<div className="online-panel online-custom-panel">
      <div className="online-section-kicker">02 / CUSTOM MATCHES</div><h2>Заочные партии.</h2>
      <div className="online-subtabs"><button className={!selectedGame?'active':''} onClick={()=>setSelectedGame(null)}>НАЙТИ</button><button onClick={()=>setSelectedGame({create:true})}>СОЗДАТЬ</button></div>
      {selectedGame?.create?<div className="online-create-form">
        <label>КАРТА<select value={mapId} onChange={e=>setMapId(e.target.value)}>{mapList.map(m=><option key={m.id} value={m.id}>{m.name} · {m.width}×{m.height}</option>)}</select></label>
        <label>КОНТРОЛЬ ВРЕМЕНИ<select value={speed} onChange={e=>{setSpeed(e.target.value);setTimeControl(CONTROLS[e.target.value][0])}}>{Object.keys(CONTROLS).map(k=><option key={k} value={k}>{LABELS[k]}</option>)}</select><select value={timeControl} onChange={e=>setTimeControl(e.target.value)}>{CONTROLS[speed].map(t=><option key={t} value={t}>{timeLabel(t)}</option>)}</select></label>
        <label className="online-check"><input type="checkbox" checked={rated} onChange={e=>setRated(e.target.checked)}/> РЕЙТИНГОВАЯ ПАРТИЯ</label>
        <label>ПАРОЛЬ ДЛЯ ДРУГА<input type="password" value={password} onChange={e=>setPassword(e.target.value)} maxLength={64} placeholder="Необязательно"/></label>
        <div className="online-rule-note">Дополнительные правила появятся здесь. Сейчас используются стандартные шахматные правила.</div>
        <button className="online-primary" onClick={createCustom} disabled={busy}>{busy?'СОЗДАЁМ…':'СОЗДАТЬ ПАРТИЮ'}</button>
      </div>:<><div className="online-search-bar"><Search size={14}/><input value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} placeholder="Название карты или никнейм"/></div><div className="online-filters"><select value={filterSpeed} onChange={e=>setFilterSpeed(e.target.value)}><option value="all">Любой режим</option>{Object.keys(CONTROLS).map(k=><option key={k} value={k}>{LABELS[k]}</option>)}</select><select value={filterTime} onChange={e=>setFilterTime(e.target.value)}><option value="all">Любое время</option>{Object.values(CONTROLS).flat().map(t=><option key={t}>{t}</option>)}</select><select value={filterPassword} onChange={e=>setFilterPassword(e.target.value)}><option value="all">Любой доступ</option><option value="open">Без пароля</option><option value="protected">С паролем</option></select><select value={filterRules} onChange={e=>setFilterRules(e.target.value)}><option value="all">Любые правила</option><option value="standard">Без доп. правил</option></select></div>
        {!selectedGame&&<div className="online-game-list">{filteredGames.length?visibleCustomGames.map(g=><button key={g.id} className="online-game-card" onClick={()=>setSelectedGame(g)}><b>{g.board_name}</b><span>{g.creator_name||'Игрок'} · {g.rated?(g.creator_rating===null?'без ELO':g.creator_rating+' ELO'):'дружеская'}</span><span>{LABELS[g.speed]} · {timeLabel(g.time_control)} · {g.board_width}×{g.board_height}</span><small>{g.rated?'РЕЙТИНГОВАЯ':'ДРУЖЕСКАЯ'} {g.has_password?' · 🔒 ПАРОЛЬ':''}</small></button>):<div className="online-empty">Пока нет ожидающих партий.</div>}</div>}{!selectedGame&&filteredGames.length>5&&<div className="online-page-controls"><button disabled={customPage===0} onClick={()=>setCustomPage(p=>Math.max(0,p-1))}>НАЗАД</button><span>{customPage+1} / {Math.ceil(filteredGames.length/5)}</span><button disabled={(customPage+1)*5>=filteredGames.length} onClick={()=>setCustomPage(p=>p+1)}>ДАЛЕЕ</button></div>}</>}
      {selectedGame&&!selectedGame.create&&<div className="online-preview">
        <button className="online-close" onClick={()=>setSelectedGame(null)}><X size={15}/></button><b>{selectedGame.board_name}</b><p>{selectedGame.creator_name||'Игрок'} · {selectedGame.rated?(selectedGame.creator_rating===null?'без ELO':selectedGame.creator_rating+' ELO'):'дружеская'}</p><p>{selectedGame.board_width}×{selectedGame.board_height} · {LABELS[selectedGame.speed]} · {timeLabel(selectedGame.time_control)}</p><small>{selectedGame.rated?'Рейтинговая партия':'Дружеская партия'} · {selectedGame.has_password?'Защищена паролем':'Без пароля'}</small><small>Правила: {Object.keys(selectedGame.special_rules||{}).length?'Дополнительные правила':'стандартные шахматы'}</small>
        {selectedGame.map_data?.board&&<div className="online-preview-board">{Array.from({length:8},(_,ri)=>Array.from({length:8},(_,fi)=>{const square=String.fromCharCode(97+fi)+(ri+1),piece=selectedGame.map_data.board[square];return <span key={square} className={(ri+fi)%2?'dark':'light'}>{piece&&<PieceIcon color={piece.color} type={piece.type} size="85%"/>}</span>}))}</div>}
        {selectedGame.has_password&&<input type="password" value={joinPassword} onChange={e=>setJoinPassword(e.target.value)} placeholder="Пароль партии"/>}
        <button className="online-primary" onClick={()=>joinCustom(selectedGame)} disabled={busy}>{busy?'ПОДКЛЮЧАЕМСЯ…':'ПРИНЯТЬ ПАРТИЮ'}</button>
      </div>}
    </div>}
    {tab==='spectate'&&<div className="online-panel"><div className="online-section-kicker">03 / LIVE GAMES</div><h2>Смотри партии.</h2><div className="online-game-list">{liveGames.length?liveGames.slice(0,5).map(g=><button key={g.id} className="online-game-card" onClick={()=>openSpectator(g)}><b>{g.white_name||'Игрок'} VS {g.black_name||'Игрок'}</b><span>{g.rated?`${g.white_rating??'—'} / ${g.black_rating??'—'} ELO`:'ДРУЖЕСКАЯ'}</span><span>{g.board_name||'Классическая'} · {g.speed.toUpperCase()} · {timeLabel(g.time_control)} · {g.is_custom?'ПОЛЬЗОВАТЕЛЬСКАЯ КАРТА '+g.board_width+'×'+g.board_height:'КЛАССИКА'}</span><small>{g.rated?'РЕЙТИНГОВАЯ':'ДРУЖЕСКАЯ'} · LIVE</small></button>):<div className="online-empty">Сейчас нет публичных активных партий.</div>}</div></div>}
    {tab==='tournaments'&&<div className="online-panel online-coming"><Trophy size={38}/><div className="online-section-kicker">04 / COMPETITIVE</div><h2>Турниры.</h2><p>Раздел в разработке. Здесь появятся сетки, расписание и таблицы лидеров.</p><span>COMING SOON</span></div>}
    {error&&<div className="online-error">{error}</div>}
    <footer className="online-footer">ГОСТЬ ИГРАЕТ КАК ANON · РЕЙТИНГ ДОСТУПЕН ПОСЛЕ РЕГИСТРАЦИИ</footer>
  </section></main>;
}
+[...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,'0')).join('');
};
const formatTime = ms => {
  const total=Math.max(0,Math.ceil(ms/1000));
  return Math.floor(total/60)+':'+String(total%60).padStart(2,'0');
};
const getLocalWorkerVersion = async () => {
  const registration = await navigator.serviceWorker?.getRegistration();
  const target = navigator.serviceWorker?.controller || registration?.active;
  if (!target) return APP_VERSION;
  return new Promise(resolve => {
    const channel=new MessageChannel();
    const timeout=setTimeout(()=>{channel.port1.close();resolve(APP_VERSION)},1200);
    channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();resolve(e.data?.version||APP_VERSION)};
    target.postMessage({type:'GET_APP_VERSION'},[channel.port2]);
  });
};

function OnlineMatch({ gameId, onBack, spectator=false }) {
  const [game,setGame]=useState(null);
  const [players,setPlayers]=useState({});
  const [ratings,setRatings]=useState({});
  const [selected,setSelected]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [chat,setChat]=useState([]);
  const [message,setMessage]=useState('');
  const [clockNow,setClockNow]=useState(Date.now());
  const [ratingChange,setRatingChange]=useState(null);
  const channelRef=useRef(null);
  const timeoutSent=useRef(false);
  const [user,setUser]=useState(null);

  useEffect(()=>{
    let active=true;
    supabase.auth.getUser().then(({data})=>{if(active)setUser(data.user||null)});
    supabase.from('online_games').select('*').eq('id',gameId).single().then(({data,error:e})=>{
      if(!active)return;
      if(e)setError(e.message); else setGame(data);
    });
    const channel=supabase.channel('online-game-'+gameId)
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'online_games',filter:'id=eq.'+gameId},payload=>setGame(payload.new))
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'online_chat',filter:'game_id=eq.'+gameId},payload=>setChat(old=>[...old,payload.new]))
      .subscribe();
    channelRef.current=channel;
    supabase.from('online_chat').select('*').eq('game_id',gameId).order('created_at',{ascending:true}).limit(80)
      .then(({data})=>{if(active&&data)setChat(data)});
    const timer=setInterval(()=>setClockNow(Date.now()),250);
    return ()=>{active=false;clearInterval(timer);supabase.removeChannel(channel)};
  },[gameId]);

  useEffect(()=>{
    if(!game)return;
    const ids=[game.white_id,game.black_id].filter(Boolean);
    supabase.from('profiles').select('id,username,avatar').in('id',ids).then(({data})=>{
      const next={};(data||[]).forEach(p=>next[p.id]=p);setPlayers(next);
    });
    supabase.from('player_ratings').select('*').in('user_id',ids).then(({data})=>{
      const next={};(data||[]).forEach(p=>next[p.user_id]=p);setRatings(next);
    });
  },[game?.white_id,game?.black_id,game?.speed]);

  const fen = useMemo(()=>{
    if(!game)return new Chess().fen();
    if(game.moves?.length)return game.fen;
    if(game.is_custom&&game.map_data)return getFenFromMap(game.map_data);
    return game.fen||game.initial_fen;
  },[game]);
  const chess = useMemo(()=>{try{return new Chess(fen)}catch{return new Chess()}},[fen]);
  const isWhite=game&&user&&game.white_id===user.id;
  const isBlack=game&&user&&game.black_id===user.id;
  const myTurn=!spectator&&game?.status==='active'&&((isWhite&&chess.turn()==='w')||(isBlack&&chess.turn()==='b'));
  const whiteElapsed=game&&chess.turn()==='w'&&game.status==='active'?Math.max(0,clockNow-new Date(game.turn_started_at).getTime()):0;
  const blackElapsed=game&&chess.turn()==='b'&&game.status==='active'?Math.max(0,clockNow-new Date(game.turn_started_at).getTime()):0;
  const whiteClock=Math.max(0,(game?.white_ms||0)-whiteElapsed);
  const blackClock=Math.max(0,(game?.black_ms||0)-blackElapsed);
  const speedKey=game?.speed||'blitz';
  const displayName=id=>!id?'Ожидание':game?.[id===game.white_id?'white_is_anonymous':'black_is_anonymous']?'Anon':players[id]?.username||'Игрок';
  const board=chess.board();

  useEffect(()=>{
    if(!game||game.status!=='active'||spectator||timeoutSent.current)return;
    const activeClock=chess.turn()==='w'?whiteClock:blackClock;
    if(!isWhite&&!isBlack||activeClock>0)return;
    timeoutSent.current=true;
    supabase.functions.invoke('online-move',{body:{action:'timeout',gameId}}).then(({error:e})=>{
      if(e)setError(e.message);
    });
  },[whiteClock,blackClock,game?.status,spectator,isWhite,isBlack,gameId]);

  async function playMove(from,to){
    if(!myTurn||busy)return;
    const candidates=chess.moves({square:from,verbose:true}).filter(m=>m.to===to);
    if(!candidates.length)return;
    const promotion=candidates.some(m=>m.promotion)?'q':undefined;
    setBusy(true);setError('');
    const {data,error:e}=await supabase.functions.invoke('online-move',{
      body:{action:'move',gameId,move:{from,to,...(promotion?{promotion}:{})}}
    });
    if(e){let message=e.message;try{const payload=await e.context?.json();if(payload?.error)message=payload.error}catch{}setError(message)}
    else if(data?.game){setGame(data.game);if(data.ratingChange)setRatingChange(data.ratingChange)}
    setBusy(false);setSelected(null);
  }
  function clickSquare(square){
    if(!myTurn||busy)return;
    if(selected&&chess.moves({square:selected,verbose:true}).some(m=>m.to===square)){playMove(selected,square);return}
    const piece=chess.get(square);
    if(piece&&piece.color===chess.turn())setSelected(square);else setSelected(null);
  }
  async function resign(){
    if(!game||game.status!=='active'||!myTurn)return;
    if(!window.confirm('Сдаться в этой партии?'))return;
    setBusy(true);
    const {data,error:e}=await supabase.functions.invoke('online-move',{body:{action:'resign',gameId}});
    if(e)setError(e.message);else if(data?.game){setGame(data.game);setRatingChange(data.ratingChange)}
    setBusy(false);
  }
  async function sendChat(e){
    e.preventDefault();
    const clean=message.trim().slice(0,500);
    if(!clean||!user||user.is_anonymous)return;
    const {error:e2}=await supabase.from('online_chat').insert({game_id:gameId,user_id:user.id,message:clean});
    if(e2)setError(e2.message);else setMessage('');
  }

  if(!game)return <section className="online-match"><button className="online-back" onClick={onBack}><ArrowLeft/> НАЗАД</button><p>{error||'Загружаем партию…'}</p></section>;
  const files=['a','b','c','d','e','f','g','h'];
  const ranks=[8,7,6,5,4,3,2,1];
  const legal=selected?chess.moves({square:selected,verbose:true}).map(m=>m.to):[];
  const myRating=ratings[user?.id]?.[speedKey];
  return <section className="online-match">
    <div className="online-match-head"><button className="online-back" onClick={onBack}><ArrowLeft size={16}/> НАЗАД</button><span>{game.is_custom?game.board_name:'КЛАССИЧЕСКАЯ ПАРТИЯ'} · {game.time_control}</span><span className={'online-live-state '+game.status}>{game.status==='active'?'LIVE':game.status==='finished'?'ЗАВЕРШЕНА':'ОЖИДАНИЕ'}</span></div>
    <div className="online-players">
      <div className="online-player"><span className="online-avatar">♚</span><span><b>{displayName(game.black_id)}</b><small>{game.black_is_anonymous?'Без рейтинга':ratings[game.black_id]?.[speedKey]??'—'} ELO</small></span><strong className={chess.turn()==='b'&&game.status==='active'?'clock-running':''}>{formatTime(blackClock)}</strong></div>
      <div className="online-player"><span className="online-avatar">♔</span><span><b>{displayName(game.white_id)}</b><small>{game.white_is_anonymous?'Без рейтинга':ratings[game.white_id]?.[speedKey]??'—'} ELO</small></span><strong className={chess.turn()==='w'&&game.status==='active'?'clock-running':''}>{formatTime(whiteClock)}</strong></div>
    </div>
    <div className="online-board-wrap"><div className="online-board">{ranks.map((rank,ri)=>files.map((file,fi)=>{
      const square=file+rank,piece=board[ri][fi],light=(ri+fi)%2===0;
      return <button key={square} className={'online-square '+(light?'light':'dark')+(selected===square?' selected':'')+(legal.includes(square)?' legal':'')} onClick={()=>clickSquare(square)} disabled={!myTurn||busy}>
        {fi===0&&<small>{rank}</small>}{ri===7&&<small className="file">{file}</small>}
        {piece&&<PieceIcon color={piece.color} type={piece.type} size="86%"/>}
        {legal.includes(square)&&<i/>}
      </button>;
    }))}</div></div>
    {game.status==='finished'&&<div className="online-result">{game.winner==='draw'?'НИЧЬЯ':game.winner==='white'?'ПОБЕДА БЕЛЫХ':'ПОБЕДА ЧЁРНЫХ'} · {game.result_reason||'ИТОГ'}{ratingChange&&<small> ELO: {JSON.stringify(ratingChange)}</small>}</div>}
    {error&&<div className="online-error">{error}</div>}
    <div className="online-match-actions">{!spectator&&game.status==='active'&&<button onClick={resign} disabled={busy}><Flag size={14}/> СДАТЬСЯ</button>}<span>{game.moves?.length||0} ПОЛУХОДОВ</span></div>
    <div className="online-chat">
      <div className="online-chat-title"><MessageCircle size={14}/> ЧАТ ПАРТИИ</div>
      <div className="online-chat-messages">{chat.map(item=><p key={item.id}><b>{players[item.user_id]?.username||'Игрок'}</b> {item.message}</p>)}</div>
      {user&&!user.is_anonymous?<form onSubmit={sendChat}><input value={message} onChange={e=>setMessage(e.target.value)} maxLength={500} placeholder="Сообщение…"/><button disabled={!message.trim()}>ОТПРАВИТЬ</button></form>:<small>Чат доступен зарегистрированным игрокам.</small>}
    </div>
  </section>;
}

export default function OnlineLobby({onBack,onRequestUpdate,savedMaps:mapsProp=[]}) {
  const [tab,setTab]=useState('random');
  const [speed,setSpeed]=useState('blitz');
  const [timeControl,setTimeControl]=useState('5+0');
  const [queueing,setQueueing]=useState(false);
  const [gameId,setGameId]=useState('');
  const [spectator,setSpectator]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [access,setAccess]=useState('checking');
  const [remoteVersion,setRemoteVersion]=useState('');
  const [customGames,setCustomGames]=useState([]);
  const [liveGames,setLiveGames]=useState([]);
  const [savedMaps,setSavedMaps]=useState(mapsProp.length?mapsProp:readSavedMaps());
  const [mapId,setMapId]=useState('classic');
  const [rated,setRated]=useState(true);
  const [password,setPassword]=useState('');
  const [joinPassword,setJoinPassword]=useState('');
  const [selectedGame,setSelectedGame]=useState(null);
  const [filterSpeed,setFilterSpeed]=useState('all');
  const [filterTime,setFilterTime]=useState('all');
  const [filterPassword,setFilterPassword]=useState('all');
  const [user,setUser]=useState(null);

  useEffect(()=>{
    let alive=true;
    const check=async()=>{
      if(!navigator.onLine){if(alive)setAccess('offline');return}
      try{
        const local=await getLocalWorkerVersion();
        const response=await fetch(import.meta.env.BASE_URL+'version.json?online-check='+Date.now(),{cache:'no-store'});
        if(!response.ok)throw new Error('Не удалось проверить версию приложения.');
        const remote=await response.json();
        if(!alive)return;
        setRemoteVersion(remote.version||'');
        const parts=v=>String(v||'0').split('.').map(Number);
        const compare=(a,b)=>{for(let i=0;i<Math.max(parts(a).length,parts(b).length);i++){const d=(parts(a)[i]||0)-(parts(b)[i]||0);if(d)return d}return 0};
        if(compare(local,remote.version)<0)setAccess('outdated');
        else if(compare(local,remote.version)>0)setAccess('outdated');
        else setAccess('ready');
      }catch(e){if(alive)setAccess(navigator.onLine?'error':'offline')}
    };
    check();
    const online=()=>check(),offline=()=>setAccess('offline');
    window.addEventListener('online',online);window.addEventListener('offline',offline);
    return()=>{alive=false;window.removeEventListener('online',online);window.removeEventListener('offline',offline)};
  },[]);

  useEffect(()=>{
    supabase.auth.getUser().then(({data})=>setUser(data.user||null));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>setUser(session?.user||null));
    return()=>subscription.unsubscribe();
  },[]);

  async function ensureIdentity(){
    const {data:{session}}=await supabase.auth.getSession();
    if(session?.user){setUser(session.user);return session.user}
    const {data,error:e}=await supabase.auth.signInAnonymously();
    if(e)throw new Error('Не удалось создать гостевую сессию. Проверьте, включены ли Anonymous Sign-Ins в Supabase: '+e.message);
    setUser(data.user);return data.user;
  }
  async function findOpponent(){
    setBusy(true);setError('');
    try{
      await ensureIdentity();
      const {data,error:e}=await supabase.rpc('find_random_match',{p_speed:speed,p_time_control:timeControl});
      if(e)throw e;
      const result=Array.isArray(data)?data[0]:data;
      if(result?.matched&&result.game_id){setGameId(result.game_id);setQueueing(false)}
      else setQueueing(true);
    }catch(e){setError(e.message||'Не удалось начать поиск.')}
    finally{setBusy(false)}
  }
  useEffect(()=>{
    if(!queueing)return;
    let active=true,timeout;
    const poll=async()=>{
      const {data,error:e}=await supabase.rpc('get_my_queue_status');
      if(!active)return;
      if(e){setError(e.message);setQueueing(false);return}
      const status=Array.isArray(data)?data[0]:data;
      if(status?.status==='matched'&&status.game_id){setGameId(status.game_id);setQueueing(false);return}
      timeout=setTimeout(poll,2200);
    };
    timeout=setTimeout(poll,1800);
    return()=>{active=false;clearTimeout(timeout)};
  },[queueing]);
  useEffect(()=>()=>{supabase.auth.getSession().then(({data})=>{if(data.session)supabase.rpc('cancel_random_queue')})},[]);
  async function cancelSearch(){
    await supabase.rpc('cancel_random_queue');setQueueing(false);
  }
  async function refreshGames(){
    const [custom,live]=await Promise.all([
      supabase.from('online_games').select('*').eq('is_custom',true).eq('status','waiting').eq('is_public',true).order('created_at',{ascending:false}).limit(40),
      supabase.from('online_games').select('*').eq('status','active').eq('is_public',true).order('created_at',{ascending:false}).limit(40)
    ]);
    const all=[...(custom.data||[]),...(live.data||[])];
    const ids=[...new Set(all.map(g=>g.white_id).filter(Boolean))];
    const [profilesResult,ratingsResult]=ids.length?await Promise.all([
      supabase.from('profiles').select('id,username').in('id',ids),
      supabase.from('player_ratings').select('user_id,bullet,blitz,rapid').in('user_id',ids)
    ]):[{data:[]},{data:[]}];
    const names=Object.fromEntries((profilesResult.data||[]).map(p=>[p.id,p.username]));
    const ratingRows=Object.fromEntries((ratingsResult.data||[]).map(p=>[p.user_id,p]));
    const decorate=g=>({...g,creator_name:g.white_is_anonymous?'Anon':names[g.white_id]||'Игрок',creator_rating:g.white_is_anonymous?null:ratingRows[g.white_id]?.[g.speed]??null});
    if(custom.data)setCustomGames(custom.data.map(decorate));
    if(live.data)setLiveGames(live.data.map(decorate));
  }
  useEffect(()=>{if(access!=='ready')return;refreshGames();const id=setInterval(refreshGames,10000);return()=>clearInterval(id)},[access]);
  const filteredGames=customGames.filter(g=>(filterSpeed==='all'||g.speed===filterSpeed)&&(filterTime==='all'||g.time_control===filterTime)&&(filterPassword==='all'||(filterPassword==='protected'?!!g.has_password:!g.has_password)));
  const mapList=[CLASSIC_MAP,...savedMaps];
  const chosenMap=mapList.find(m=>m.id===mapId)||CLASSIC_MAP;
  async function createCustom(){
    setBusy(true);setError('');
    try{
      if(chosenMap.width!==8||chosenMap.height!==8)throw new Error('Онлайн-движок пока поддерживает пользовательские карты 8×8. Карты другого размера можно будет добавить после подключения движка шахматных вариантов.');
      const kings=Object.values(chosenMap.board||{}).filter(p=>p.type==='k');
      if(kings.filter(p=>p.color==='w').length!==1||kings.filter(p=>p.color==='b').length!==1)throw new Error('На карте должен быть ровно один белый и один чёрный король.');
      const identity=await ensureIdentity();
      if(rated&&identity.is_anonymous)throw new Error('Для рейтинговой партии нужно войти в зарегистрированный аккаунт.');
      const passwordDigest=await digest(password);
      const {data,error:e}=await supabase.rpc('create_custom_online_game',{
        p_speed:speed,p_time_control:timeControl,p_rated:rated,p_is_public:true,p_password_digest:passwordDigest,
        p_map_data:chosenMap,p_board_name:chosenMap.name,p_board_width:chosenMap.width,p_board_height:chosenMap.height,
        p_special_rules:{}
      });
      if(e)throw e;
      setGameId(data);setSpectator(false);
    }catch(e){setError(e.message||'Не удалось создать партию.')}
    finally{setBusy(false)}
  }
  async function joinCustom(g){
    setBusy(true);setError('');
    try{
      await ensureIdentity();
      const passwordDigest=await digest(joinPassword);
      const {data,error:e}=await supabase.rpc('join_custom_online_game',{p_game_id:g.id,p_password_digest:passwordDigest});
      if(e)throw e;
      setGameId(data);setSpectator(false);setSelectedGame(null);setJoinPassword('');
    }catch(e){setError(e.message||'Не удалось присоединиться.')}
    finally{setBusy(false)}
  }
  async function openSpectator(g){
    setGameId(g.id);setSpectator(true);
  }

  if(gameId)return <OnlineMatch gameId={gameId} spectator={spectator} onBack={()=>{setGameId('');setSpectator(false);refreshGames()}}/>;
  if(access==='checking')return <main className="app-shell"><section className="online-screen"><button className="online-back" onClick={onBack}><ArrowLeft/> НАЗАД</button><p>Проверяем подключение и версию…</p></section></main>;
  if(access!=='ready')return <main className="app-shell"><section className="online-screen"><button className="online-back" onClick={onBack}><ArrowLeft/> НАЗАД</button><div className="online-gate"><Swords size={32}/><h2>{access==='offline'?'НЕТ ПОДКЛЮЧЕНИЯ К ИНТЕРНЕТУ':access==='outdated'?'НУЖНО ОБНОВИТЬ ИГРУ':'ОНЛАЙН НЕДОСТУПЕН'}</h2><p>{access==='offline'?'Подключитесь к интернету, чтобы искать соперников и подключаться к партиям.':access==='outdated'?'Версия игры на устройстве не совпадает с серверной. Обновите Chess Chaos перед входом в онлайн.':'Не удалось проверить версию. Проверьте подключение и попробуйте ещё раз.'}</p>{access==='outdated'?<button className="online-primary" onClick={onRequestUpdate}>ОБНОВИТЬ ИГРУ</button>:<button className="online-primary" onClick={()=>window.location.reload()}><RefreshCw size={15}/> ПОВТОРИТЬ ПРОВЕРКУ</button>}</div></section></main>;

  return <main className="app-shell"><section className="online-screen">
    <header className="online-header"><button className="online-back" onClick={onBack}><ArrowLeft size={16}/> НАЗАД</button><div><b>CHESS CHAOS / ONLINE</b><small>СЕТЕВАЯ ИГРА</small></div><span className="online-version">v{remoteVersion}</span><AuthControls/></header>
    <nav className="online-tabs">
      <button className={tab==='random'?'active':''} onClick={()=>setTab('random')}><Search/>СЛУЧАЙНО</button>
      <button className={tab==='custom'?'active':''} onClick={()=>{setTab('custom');refreshGames()}}><Swords/>ЗАОЧНЫЕ</button>
      <button className={tab==='spectate'?'active':''} onClick={()=>{setTab('spectate');refreshGames()}}><Eye/>ПРОСМОТР</button>
      <button className={tab==='tournaments'?'active':''} onClick={()=>setTab('tournaments')}><Trophy/>ТУРНИРЫ</button>
    </nav>
    {tab==='random'&&<div className="online-panel">
      <div className="online-section-kicker">01 / MATCHMAKING</div><h2>Найди соперника.</h2><p>Классические шахматы. Стороны определяются случайно.</p>
      <div className="online-speed-row">{Object.keys(CONTROLS).map(key=><button key={key} className={speed===key?'active':''} onClick={()=>{setSpeed(key);setTimeControl(CONTROLS[key][0])}}>{LABELS[key]}</button>)}</div>
      <div className="online-time-grid">{CONTROLS[speed].map(t=><button key={t} className={timeControl===t?'active':''} onClick={()=>setTimeControl(t)}><Clock3 size={15}/><b>{t}</b></button>)}</div>
      <div className="online-rating-note"><span>РЕЙТИНГ</span><b>{user?.is_anonymous?'Без рейтинга':user?'Учитывается':'После входа в аккаунт'}</b><small>Гости играют примерно в диапазоне 300–600 ELO.</small></div>
      {queueing?<div className="online-searching"><i/><b>ИЩЕМ СОПЕРНИКА</b><small>{LABELS[speed]} · {timeControl}</small><button onClick={cancelSearch}>ОТМЕНИТЬ ПОИСК</button></div>:<button className="online-primary" disabled={busy} onClick={findOpponent}>{busy?'ПОДКЛЮЧАЕМСЯ…':'НАЙТИ СОПЕРНИКА'} <Search size={16}/></button>}
    </div>}
    {tab==='custom'&&<div className="online-panel online-custom-panel">
      <div className="online-section-kicker">02 / CUSTOM MATCHES</div><h2>Заочные партии.</h2>
      <div className="online-subtabs"><button className={!selectedGame?'active':''} onClick={()=>setSelectedGame(null)}>НАЙТИ</button><button onClick={()=>setSelectedGame({create:true})}>СОЗДАТЬ</button></div>
      {selectedGame?.create?<div className="online-create-form">
        <label>КАРТА<select value={mapId} onChange={e=>setMapId(e.target.value)}>{mapList.map(m=><option key={m.id} value={m.id}>{m.name} · {m.width}×{m.height}</option>)}</select></label>
        <label>КОНТРОЛЬ ВРЕМЕНИ<select value={speed} onChange={e=>{setSpeed(e.target.value);setTimeControl(CONTROLS[e.target.value][0])}}>{Object.keys(CONTROLS).map(k=><option key={k} value={k}>{LABELS[k]}</option>)}</select><select value={timeControl} onChange={e=>setTimeControl(e.target.value)}>{CONTROLS[speed].map(t=><option key={t}>{t}</option>)}</select></label>
        <label className="online-check"><input type="checkbox" checked={rated} onChange={e=>setRated(e.target.checked)}/> РЕЙТИНГОВАЯ ПАРТИЯ</label>
        <label>ПАРОЛЬ ДЛЯ ДРУГА<input type="password" value={password} onChange={e=>setPassword(e.target.value)} maxLength={64} placeholder="Необязательно"/></label>
        <div className="online-rule-note">Дополнительные правила появятся здесь. Сейчас используются стандартные шахматные правила.</div>
        <button className="online-primary" onClick={createCustom} disabled={busy}>{busy?'СОЗДАЁМ…':'СОЗДАТЬ ПАРТИЮ'}</button>
      </div>:<><div className="online-filters"><select value={filterSpeed} onChange={e=>setFilterSpeed(e.target.value)}><option value="all">Любой режим</option>{Object.keys(CONTROLS).map(k=><option key={k} value={k}>{LABELS[k]}</option>)}</select><select value={filterTime} onChange={e=>setFilterTime(e.target.value)}><option value="all">Любое время</option>{Object.values(CONTROLS).flat().map(t=><option key={t}>{t}</option>)}</select><select value={filterPassword} onChange={e=>setFilterPassword(e.target.value)}><option value="all">Любой доступ</option><option value="open">Без пароля</option><option value="protected">С паролем</option></select></div>
        <div className="online-game-list">{filteredGames.length?filteredGames.map(g=><button key={g.id} className="online-game-card" onClick={()=>setSelectedGame(g)}><b>{g.board_name}</b><span>{g.creator_name||'Игрок'} · {g.creator_rating===null?'без ELO':g.creator_rating+' ELO'}</span><span>{LABELS[g.speed]} · {g.time_control} · {g.board_width}×{g.board_height}</span><small>{g.rated?'РЕЙТИНГОВАЯ':'ДРУЖЕСКАЯ'} {g.has_password?' · 🔒 ПАРОЛЬ':''}</small></button>):<div className="online-empty">Пока нет ожидающих партий.</div>}</div></>}
      {selectedGame&&!selectedGame.create&&<div className="online-preview">
        <button className="online-close" onClick={()=>setSelectedGame(null)}><X size={15}/></button><b>{selectedGame.board_name}</b><p>{selectedGame.creator_name||'Игрок'} · {selectedGame.creator_rating===null?'без ELO':selectedGame.creator_rating+' ELO'}</p><p>{selectedGame.board_width}×{selectedGame.board_height} · {LABELS[selectedGame.speed]} · {selectedGame.time_control}</p><small>{selectedGame.rated?'Рейтинговая партия':'Дружеская партия'} · {selectedGame.has_password?'Защищена паролем':'Без пароля'}</small>
        {selectedGame.map_data?.board&&<div className="online-preview-board">{Array.from({length:8},(_,ri)=>Array.from({length:8},(_,fi)=>{const square=String.fromCharCode(97+fi)+(8-ri),piece=selectedGame.map_data.board[square];return <span key={square} className={(ri+fi)%2?'dark':'light'}>{piece&&<PieceIcon color={piece.color} type={piece.type} size="85%"/>}</span>}))}</div>}
        {selectedGame.has_password&&<input type="password" value={joinPassword} onChange={e=>setJoinPassword(e.target.value)} placeholder="Пароль партии"/>}
        <button className="online-primary" onClick={()=>joinCustom(selectedGame)} disabled={busy}>{busy?'ПОДКЛЮЧАЕМСЯ…':'ПРИНЯТЬ ПАРТИЮ'}</button>
      </div>}
    </div>}
    {tab==='spectate'&&<div className="online-panel"><div className="online-section-kicker">03 / LIVE GAMES</div><h2>Смотри партии.</h2><div className="online-game-list">{liveGames.length?liveGames.map(g=><button key={g.id} className="online-game-card" onClick={()=>openSpectator(g)}><b>{g.board_name||'Классическая'} · {g.speed.toUpperCase()}</b><span>{g.creator_name||'Игрок'} · {g.creator_rating===null?'без ELO':g.creator_rating+' ELO'}</span><span>{g.time_control} · {g.is_custom?'ПОЛЬЗОВАТЕЛЬСКАЯ КАРТА':'КЛАССИКА'}</span><small>{g.rated?'РЕЙТИНГОВАЯ':'ДРУЖЕСКАЯ'} · LIVE</small></button>):<div className="online-empty">Сейчас нет публичных активных партий.</div>}</div></div>}
    {tab==='tournaments'&&<div className="online-panel online-coming"><Trophy size={38}/><div className="online-section-kicker">04 / COMPETITIVE</div><h2>Турниры.</h2><p>Раздел в разработке. Здесь появятся сетки, расписание и таблицы лидеров.</p><span>COMING SOON</span></div>}
    {error&&<div className="online-error">{error}</div>}
    <footer className="online-footer">ГОСТЬ ИГРАЕТ КАК ANON · РЕЙТИНГ ДОСТУПЕН ПОСЛЕ РЕГИСТРАЦИИ</footer>
  </section></main>;
}
