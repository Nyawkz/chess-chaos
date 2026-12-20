import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { LogIn, UserPlus, LogOut, X, Mail, Lock, UserRound, ShieldCheck, Check } from 'lucide-react';

const AVATARS = [
  { id: 'knight', emoji: '♞', label: 'Конь' },
  { id: 'king', emoji: '♚', label: 'Король' },
  { id: 'queen', emoji: '♛', label: 'Ферзь' },
  { id: 'rook', emoji: '♜', label: 'Ладья' },
  { id: 'bishop', emoji: '♝', label: 'Слон' },
  { id: 'pawn', emoji: '♟', label: 'Пешка' },
  { id: 'fox', emoji: '🦊', label: 'Лиса' },
  { id: 'owl', emoji: '🦉', label: 'Сова' },
  { id: 'wolf', emoji: '🐺', label: 'Волк' },
  { id: 'dragon', emoji: '🐉', label: 'Дракон' },
  { id: 'cat', emoji: '🐈', label: 'Кот' },
  { id: 'robot', emoji: '🤖', label: 'Робот' }
];
const PENDING_KEY = 'chess-chaos-pending-profile';
const avatarFor = id => AVATARS.find(item => item.id === id) || AVATARS[0];

export default function AuthControls() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [modal, setModal] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [avatar, setAvatar] = useState('knight');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'SIGNED_OUT') {
        setProfile(null);
        setModal('');
      }
      if (event === 'PASSWORD_RECOVERY') {
        setRecovery(true);
        setModal('reset');
        setError('');
        setNotice('');
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadProfile() {
      if (!session?.user?.id) {
        setProfile(null);
        setProfileLoading(false);
        return;
      }
      setProfileLoading(true);
      const { data, error: profileError } = await supabase
        .from('profiles')
        .select('id, username, avatar')
        .eq('id', session.user.id)
        .maybeSingle();
      if (cancelled) return;
      if (profileError) {
        setError('Не удалось загрузить профиль: ' + profileError.message);
        setProfileLoading(false);
        return;
      }
      if (data) {
        setProfile(data);
        localStorage.removeItem(PENDING_KEY);
        setUsername(data.username);
        setAvatar(data.avatar);
        setModal(current => current === 'profile' ? '' : current);
      } else {
        let pending = null;
        try { pending = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null'); } catch {}
        if (pending && typeof pending.email === 'string' && pending.email.toLowerCase() === String(session.user.email || '').toLowerCase()) {
          setUsername(typeof pending.username === 'string' ? pending.username.slice(0, 16) : '');
          setAvatar(AVATARS.some(item => item.id === pending.avatar) ? pending.avatar : 'knight');
        } else {
          localStorage.removeItem(PENDING_KEY);
          const suggested = (session.user.user_metadata?.full_name || session.user.user_metadata?.name || session.user.email?.split('@')[0] || '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 16);
          setUsername(suggested.length >= 3 ? suggested : '');
          setAvatar('knight');
        }
        setModal('profile');
      }
      setProfileLoading(false);
    }
    loadProfile();
    return () => { cancelled = true; };
  }, [session?.user?.id]);

  function open(which) {
    setModal(which);
    setError('');
    setNotice('');
    setPassword('');
    setRecovery(false);
    if (which === 'profile' && profile) {
      setUsername(profile.username);
      setAvatar(profile.avatar);
    }
  }

  async function saveProfile(event) {
    event?.preventDefault();
    const clean = username.trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(clean)) {
      setError('Никнейм: от 3 до 16 символов, только латиница, цифры и _.');
      return;
    }
    if (!session?.user?.id) {
      setError('Сначала войди в аккаунт.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    const { data, error: saveError } = await supabase
      .from('profiles')
      .upsert({ id: session.user.id, username: clean, avatar, updated_at: new Date().toISOString() }, { onConflict: 'id' })
      .select('id, username, avatar')
      .single();
    if (saveError) {
      setError(saveError.code === '23505' ? 'Этот никнейм уже занят. Выбери другой.' : saveError.message);
    } else {
      setProfile(data);
      localStorage.removeItem(PENDING_KEY);
      setModal('');
      setNotice('');
    }
    setBusy(false);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (modal === 'register') {
        const clean = username.trim();
        if (!/^[A-Za-z0-9_]{3,16}$/.test(clean)) throw new Error('Никнейм: от 3 до 16 символов, только латиница, цифры и _.');
        localStorage.setItem(PENDING_KEY, JSON.stringify({ email: email.trim().toLowerCase(), username: clean, avatar }));
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin + window.location.pathname }
        });
        if (authError) throw authError;
        if (data.session) {
          setSession(data.session);
          const { data: saved, error: profileError } = await supabase.from('profiles')
            .upsert({ id: data.user.id, username: clean, avatar }, { onConflict: 'id' })
            .select('id, username, avatar').single();
          if (profileError) throw profileError;
          setProfile(saved);
          localStorage.removeItem(PENDING_KEY);
          setModal('');
        } else {
          setModal('');
          setNotice('Письмо подтверждения отправлено. После подтверждения войди — никнейм и аватар сохранятся.');
        }
      } else if (modal === 'login') {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
        setPassword('');
        setModal('');
      } else if (modal === 'reset') {
        if (recovery) {
          const { error: authError } = await supabase.auth.updateUser({ password });
          if (authError) throw authError;
          setNotice('Пароль обновлён. Теперь можно продолжить игру.');
          setRecovery(false);
        } else {
          const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
            redirectTo: window.location.origin + window.location.pathname
          });
          if (authError) throw authError;
          setNotice('Если аккаунт с таким адресом существует, письмо для сброса пароля уже отправлено.');
        }
      }
    } catch (e) {
      setError(e.message || 'Не удалось выполнить запрос. Попробуй ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  async function googleLogin() {
    setBusy(true);
    setError('');
    try {
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + window.location.pathname }
      });
      if (authError) throw authError;
    } catch (e) {
      setError(e.message || 'Не удалось войти через Google.');
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    const { error: authError } = await supabase.auth.signOut();
    if (authError) setError(authError.message);
    setBusy(false);
  }

  const selectedAvatar = avatarFor(profile?.avatar || avatar);
  return <>
    <div className="auth-controls">
      {session?.user ? <>
        <button className="auth-account" onClick={() => open('profile')} title="Настройки игрового профиля">
          <span className="auth-avatar">{avatarFor(profile?.avatar).emoji}</span>
          <span>{profile?.username || (profileLoading ? 'ЗАГРУЗКА…' : 'ПРОФИЛЬ')}</span>
        </button>
        <button className="auth-button auth-logout" onClick={logout} disabled={busy} aria-label="Выйти"><LogOut size={14}/></button>
      </> : <>
        <button className="auth-button" onClick={() => open('login')}><LogIn size={14}/> ВХОД</button>
        <button className="auth-button auth-register" onClick={() => open('register')}><UserPlus size={14}/> РЕГИСТРАЦИЯ</button>
      </>}
    </div>

    {notice && !modal && <div className="auth-toast" role="status">{notice}</div>}
    {modal && <div className="auth-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && (modal !== 'profile' || profile)) setModal(''); }}>
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        {(modal !== 'profile' || profile) && <button className="auth-close" onClick={() => setModal('')} aria-label="Закрыть"><X size={18}/></button>}
        <div className="auth-kicker"><ShieldCheck size={14}/> CHESS CHAOS ACCOUNT</div>
        <h2 id="auth-title">{modal === 'register' ? 'Создать аккаунт' : modal === 'profile' ? (profile ? 'Игровой профиль' : 'Настрой профиль') : modal === 'reset' ? (recovery ? 'Новый пароль' : 'Восстановление') : 'С возвращением'}</h2>
        <p>{modal === 'register' ? 'Почта, пароль и игровой образ — всё в одном месте.' : modal === 'profile' ? 'Этот никнейм и аватар будут отображаться другим игрокам.' : modal === 'reset' ? 'Восстанови доступ к своему аккаунту.' : 'Войди, чтобы продолжить.'}</p>

        {modal === 'profile' ? <form onSubmit={saveProfile}>
          <label className="auth-field"><span>ИГРОВОЙ НИКНЕЙМ</span><i><UserRound size={15}/><input value={username} onChange={e => setUsername(e.target.value)} minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" placeholder="Например, Nyawkz" required/></i></label>
          <div className="avatar-picker"><span>ВЫБЕРИ АВАТАР</span><div className="avatar-grid">{AVATARS.map(item => <button type="button" key={item.id} className={avatar === item.id ? 'selected' : ''} onClick={() => setAvatar(item.id)} title={item.label} aria-label={item.label}>{item.emoji}{avatar === item.id && <Check size={12}/>}</button>)}</div></div>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'СОХРАНЯЮ…' : 'СОХРАНИТЬ ПРОФИЛЬ'}</button>
        </form> : modal === 'register' ? <form onSubmit={submit}>
          <label className="auth-field"><span>ЭЛЕКТРОННАЯ ПОЧТА</span><i><Mail size={15}/><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" required/></i></label>
          <label className="auth-field"><span>ПАРОЛЬ</span><i><Lock size={15}/><input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Минимум 6 символов" minLength={6} required/></i></label>
          <label className="auth-field"><span>ИГРОВОЙ НИКНЕЙМ</span><i><UserRound size={15}/><input value={username} onChange={e => setUsername(e.target.value)} minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" placeholder="Например, Nyawkz" required/></i></label>
          <div className="avatar-picker"><span>АВАТАР</span><div className="avatar-grid">{AVATARS.map(item => <button type="button" key={item.id} className={avatar === item.id ? 'selected' : ''} onClick={() => setAvatar(item.id)} title={item.label} aria-label={item.label}>{item.emoji}{avatar === item.id && <Check size={12}/>}</button>)}</div></div>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'СОЗДАЮ…' : 'СОЗДАТЬ АККАУНТ'}</button>
        </form> : <form onSubmit={submit}>
          {!(modal === 'reset' && recovery) && <label className="auth-field"><span>ЭЛЕКТРОННАЯ ПОЧТА</span><i><Mail size={15}/><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" required/></i></label>}
          {(modal !== 'reset' || recovery) && <label className="auth-field"><span>{recovery ? 'НОВЫЙ ПАРОЛЬ' : 'ПАРОЛЬ'}</span><i><Lock size={15}/><input type="password" autoComplete={modal === 'login' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="Минимум 6 символов" minLength={6} required/></i></label>}
          {modal === 'login' && <button type="button" className="auth-text-button" onClick={() => open('reset')}>Забыли пароль?</button>}
          {error && <div className="auth-error" role="alert">{error}</div>}
          {notice && <div className="auth-notice" role="status">{notice}</div>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'ПОДОЖДИ…' : modal === 'reset' ? (recovery ? 'СОХРАНИТЬ ПАРОЛЬ' : 'ОТПРАВИТЬ ССЫЛКУ') : 'ВОЙТИ'}</button>
        </form>}

        {modal === 'login' && <>
          <div className="auth-separator"><span>ИЛИ</span></div>
          <button className="auth-google" type="button" disabled={busy} onClick={googleLogin}><b className="google-mark">G</b><span>ПРОДОЛЖИТЬ С GOOGLE</span></button>
        </>}
        {modal === 'register' && <>
          <div className="auth-separator"><span>ИЛИ</span></div>
          <button className="auth-google" type="button" disabled={busy} onClick={googleLogin}><b className="google-mark">G</b><span>РЕГИСТРАЦИЯ ЧЕРЕЗ GOOGLE</span></button>
        </>}
        {(modal === 'login' || modal === 'register') && <div className="auth-switch">{modal === 'register' ? 'Уже есть аккаунт?' : 'Впервые здесь?'} <button onClick={() => open(modal === 'register' ? 'login' : 'register')}>{modal === 'register' ? 'Войти' : 'Регистрация'}</button></div>}
      </section>
    </div>}
  </>;
}
