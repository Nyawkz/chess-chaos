import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { LogIn, UserPlus, LogOut, X, Mail, Lock, UserRound, ShieldCheck, Languages } from 'lucide-react';
import { LANGUAGES, getLanguage, setLanguage } from './i18n.js';

const PENDING_KEY = 'chess-chaos-pending-profile';
const AVATAR_BUCKET = 'avatars';
const MAX_AVATAR_SIZE = 2 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function AvatarView({ avatar, className = '' }) {
  const isImage = typeof avatar === 'string' && /^https:\/\//i.test(avatar);
  return <span className={`auth-avatar ${className}`}>{isImage
    ? <img src={avatar} alt="" />
    : <span aria-hidden="true">♟</span>}</span>;
}

export default function AuthControls() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [modal, setModal] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [avatarFile, setAvatarFile] = useState(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [otp, setOtp] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [language, setCurrentLanguage] = useState(getLanguage);
  useEffect(() => { const update = event => setCurrentLanguage(event.detail || getLanguage()); window.addEventListener('cc-language-change', update); return () => window.removeEventListener('cc-language-change', update); }, []);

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
    if (resendSeconds <= 0) return;
    const timer = window.setInterval(() => setResendSeconds(value => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds > 0]);

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview('');
      return;
    }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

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
        .from('profiles').select('id, username, avatar').eq('id', session.user.id).maybeSingle();
      if (cancelled) return;
      if (profileError) {
        setError('Не удалось загрузить профиль: ' + profileError.message);
        setProfileLoading(false);
        return;
      }
      if (data) {
        setProfile(data);
        localStorage.removeItem(PENDING_KEY);
        setUsername(data.username || '');
        setAvatarFile(null);
        setModal(current => current === 'profile' ? '' : current);
      } else {
        setUsername('');
        setAvatarFile(null);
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
    setOtp('');
    setResendSeconds(0);
    setRecovery(false);
    if (which === 'profile' && profile) {
      setUsername(profile.username || '');
      setAvatarFile(null);
    }
  }

  function chooseAvatar(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      setError('Поддерживаются только изображения JPG, PNG и WebP.');
      return;
    }
    if (file.size > MAX_AVATAR_SIZE) {
      setError('Размер аватара не должен превышать 2 МБ.');
      return;
    }
    setError('');
    setAvatarFile(file);
  }

  async function saveProfile(event) {
    event?.preventDefault();
    const clean = username.trim().replace(/\s+/g, ' ');
    if (!/^[A-Za-z0-9 ]{3,16}$/.test(clean)) {
      setError('Никнейм: 3–16 символов. Только A–Z, 0–9 и пробелы, без спецсимволов.');
      return;
    }
    if (!session?.user?.id) {
      setError('Сначала войди в аккаунт.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      let avatar = removeAvatar ? null : (profile?.avatar || null);
      if (avatarFile) {
        const extension = avatarFile.type === 'image/png' ? 'png' : avatarFile.type === 'image/webp' ? 'webp' : 'jpg';
        const path = `${session.user.id}/avatar.${extension}`;
        const { error: uploadError } = await supabase.storage.from(AVATAR_BUCKET).upload(path, avatarFile, {
          upsert: true, contentType: avatarFile.type, cacheControl: '3600'
        });
        if (uploadError) throw uploadError;
        const { data: publicUrl } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
        avatar = publicUrl.publicUrl;
      }
      const { data, error: saveError } = await supabase.from('profiles')
        .upsert({ id: session.user.id, username: clean, avatar, updated_at: new Date().toISOString() }, { onConflict: 'id' })
        .select('id, username, avatar').single();
      if (saveError) {
        if (saveError.code === '23505') throw new Error('Этот никнейм уже занят. Выбери другой.');
        throw saveError;
      }
      setProfile(data);
      localStorage.removeItem(PENDING_KEY);
      setAvatarFile(null);
      setModal('');
    } catch (e) {
      setError(e.message || 'Не удалось сохранить профиль.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (modal === 'register') {
        const normalizedEmail = email.trim().toLowerCase();
        const { error: authError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: { emailRedirectTo: window.location.origin + window.location.pathname }
        });
        if (authError) throw authError;
        localStorage.setItem(PENDING_KEY, JSON.stringify({ email: normalizedEmail }));
        setPassword('');
        setOtp('');
        setResendSeconds(60);
        setModal('verify');
      } else if (modal === 'verify') {
        const normalizedEmail = email.trim().toLowerCase();
        const { data, error: verifyError } = await supabase.auth.verifyOtp({
          email: normalizedEmail,
          token: otp.trim(),
          type: 'signup'
        });
        if (verifyError) throw verifyError;
        if (!data.session) throw new Error('Код принят, но сессию создать не удалось. Попробуй войти.');
        setSession(data.session);
        setModal('');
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
          setNotice('Если аккаунт с таким адресом существует, письмо для сброса пароля отправлено.');
        }
      }
    } catch (e) {
      setError(e.message || 'Не удалось выполнить запрос. Попробуй ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    if (resendSeconds > 0 || busy) return;
    setBusy(true);
    setError('');
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase()
      });
      if (resendError) throw resendError;
      setResendSeconds(60);
      setNotice('Новый код отправлен на почту.');
    } catch (e) {
      setError(e.message || 'Не удалось отправить код повторно.');
    } finally {
      setBusy(false);
    }
  }

  async function googleLogin() {
    setBusy(true);
    setError('');
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname }
    });
    if (authError) {
      setError(authError.message || 'Не удалось войти через Google.');
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    const { error: authError } = await supabase.auth.signOut();
    if (authError) setError(authError.message);
    setBusy(false);
  }

  const displayedAvatar = avatarPreview || (removeAvatar ? null : profile?.avatar) || null;
  return <>
    <div className="auth-controls">
      <label className="language-picker" title="Language"><Languages size={14}/><select aria-label="Language" value={language} onChange={event => setLanguage(event.target.value)}>{LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.label}</option>)}</select></label>
      {session?.user ? <>
        <button className="auth-account" onClick={() => open('profile')} title="Настройки игрового профиля">
          <AvatarView avatar={profile?.avatar} />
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
        <h2 id="auth-title">{modal === 'register' ? 'Создать аккаунт' : modal === 'verify' ? 'Проверка почты' : modal === 'profile' ? (profile ? 'Игровой профиль' : 'Создай игровой профиль') : modal === 'reset' ? (recovery ? 'Новый пароль' : 'Восстановление') : 'С возвращением'}</h2>
        <p>{modal === 'register' ? 'Зарегистрируйся с помощью почты и пароля или Google.' : modal === 'verify' ? 'Введи шестизначный код, отправленный на ' + email + '.' : modal === 'profile' ? 'Этот никнейм и аватар будут отображаться другим игрокам.' : modal === 'reset' ? 'Восстанови доступ к своему аккаунту.' : 'Войди, чтобы продолжить.'}</p>

        {modal === 'verify' ? <form onSubmit={submit}>
          <label className="auth-field"><span>КОД ИЗ ПИСЬМА</span><i><ShieldCheck size={15}/><input inputMode="numeric" autoComplete="one-time-code" type="text" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" pattern="[0-9]{6}" maxLength={6} required/></i></label>
          {error && <div className="auth-error" role="alert">{error}</div>}
          {notice && <div className="auth-notice" role="status">{notice}</div>}
          <button className="auth-submit" type="submit" disabled={busy || otp.length !== 6}>{busy ? 'ПРОВЕРЯЮ…' : 'ПОДТВЕРДИТЬ ПОЧТУ'}</button>
          <div className="auth-verify-actions">
            <button type="button" className="auth-text-button" onClick={resendCode} disabled={busy || resendSeconds > 0}>{resendSeconds > 0 ? 'Отправить повторно через ' + resendSeconds + ' сек.' : 'Отправить код повторно'}</button>
            <button type="button" className="auth-text-button" onClick={() => { setModal('register'); setOtp(''); setPassword(''); setError(''); setNotice(''); setResendSeconds(0); }}>← Назад, изменить почту</button>
          </div>
        </form> : modal === 'profile' ? <form onSubmit={saveProfile}>
          <label className="auth-field"><span>ИГРОВОЙ НИКНЕЙМ</span><i><UserRound size={15}/><input value={username} onChange={e => setUsername(e.target.value)} minLength={3} maxLength={16} pattern="[A-Za-z0-9 ]{3,16}" placeholder="Твой никнейм" required/></i></label>
          <div className="auth-avatar-upload">
            <span className="auth-avatar-label">АВАТАР · НЕОБЯЗАТЕЛЬНО</span>
            <div className="auth-avatar-row">
              <AvatarView avatar={displayedAvatar} className="auth-avatar-large"/>
              <div className="auth-avatar-actions">
                <label className="auth-file-button">{avatarFile ? 'ИЗМЕНИТЬ ФОТО' : 'ЗАГРУЗИТЬ ИЗОБРАЖЕНИЕ'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseAvatar} disabled={busy}/></label>
                <small>JPG, PNG или WebP · до 2 МБ. Если фото нет — будет пешка.</small>
                {avatarFile && <button type="button" className="auth-text-button" onClick={() => { setAvatarFile(null); setRemoveAvatar(true); }}>УБРАТЬ ФОТО</button>}
              </div>
            </div>
          </div>
          <div className="auth-hint">3–16 символов · A–Z · 0–9 · пробел · без спецсимволов</div>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'СОХРАНЯЮ…' : 'СОХРАНИТЬ ПРОФИЛЬ'}</button>
        </form> : modal === 'register' ? <form onSubmit={submit}>
          <label className="auth-field"><span>ЭЛЕКТРОННАЯ ПОЧТА</span><i><Mail size={15}/><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" required/></i></label>
          <label className="auth-field"><span>ПАРОЛЬ</span><i><Lock size={15}/><input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Минимум 6 символов" minLength={6} required/></i></label>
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

        {(modal === 'login' || modal === 'register') && <>
          <div className="auth-separator"><span>ИЛИ</span></div>
          <button className="auth-google" type="button" disabled={busy} onClick={googleLogin}><b className="google-mark">G</b><span>{modal === 'register' ? 'ЗАРЕГИСТРИРОВАТЬСЯ С GOOGLE' : 'ПРОДОЛЖИТЬ С GOOGLE'}</span></button>
          <div className="auth-switch">{modal === 'register' ? 'Уже есть аккаунт?' : 'Впервые здесь?'} <button onClick={() => open(modal === 'register' ? 'login' : 'register')}>{modal === 'register' ? 'Войти' : 'Регистрация'}</button></div>
        </>}
      </section>
    </div>}
  </>;
}
