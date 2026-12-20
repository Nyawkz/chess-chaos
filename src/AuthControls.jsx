import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { LogIn, UserPlus, LogOut, X, Mail, Lock, UserRound, ShieldCheck, Languages } from 'lucide-react';
import { LANGUAGES, getLanguage, setLanguage, getText } from './i18n.js';

const PENDING_KEY = 'chess-chaos-pending-profile';
const OWNER_ID = 'b8a5b2e7-4fd2-4ce7-8e2a-0e67c4e82315';
const AVATAR_BUCKET = 'avatars';
const MAX_AVATAR_SIZE = 5 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

function AvatarView({ avatar, className = '' }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [avatar]);
  const isRemote = typeof avatar === 'string' && /^https?:\/\//i.test(avatar);
  const isPreview = typeof avatar === 'string' && /^blob:/i.test(avatar);
  const isStoragePath = typeof avatar === 'string' && /^[0-9a-f-]{36}\/avatar-[0-9a-f-]{36}\.webp$/i.test(avatar);
  const src = isRemote || isPreview ? avatar : isStoragePath
    ? supabase.storage.from(AVATAR_BUCKET).getPublicUrl(avatar).data.publicUrl
    : '';
  return <span className={`auth-avatar ${className}`}>{src && !failed
    ? <img src={src} alt="" onError={() => setFailed(true)} />
    : <span aria-hidden="true">♟</span>}</span>;
}

export default function AuthControls({ onOpenAdmin }) {
  const [session, setSession] = useState(null);
  const [isOwner, setIsOwner] = useState(false);
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [modal, setModal] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [skillLevel, setSkillLevel] = useState('beginner');
  const [avatarFile, setAvatarFile] = useState(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [language, setCurrentLanguage] = useState(getLanguage);
  const t = key => getText(key, language);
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
    setIsOwner(false);
    if (!session?.user?.id || session.user.is_anonymous || session.user.id !== OWNER_ID) return () => { cancelled = true; };
    supabase.functions.invoke('admin-console', { body: { action: 'owner_status' } })
      .then(({ data, error: ownerError }) => {
        if (!cancelled) setIsOwner(!ownerError && data?.owner === true);
      })
      .catch(() => { if (!cancelled) setIsOwner(false); });
    return () => { cancelled = true; };
  }, [session?.user?.id]);

  useEffect(() => {
    let cancelled = false;
    async function loadProfile() {
      if (!session?.user?.id || session.user.is_anonymous) {
        setProfile(null);
        setProfileLoading(false);
        return;
      }
      setProfileLoading(true);
      const { data, error: profileError } = await supabase
        .from('profiles').select('id, username, avatar, skill_level').eq('id', session.user.id).maybeSingle();
      if (cancelled) return;
      if (profileError) {
        setError(t('Не удалось загрузить профиль: ') + profileError.message);
        setProfileLoading(false);
        return;
      }
      if (data) {
        setProfile(data);
        localStorage.removeItem(PENDING_KEY);
        setUsername(data.username || '');
        setSkillLevel(data.skill_level || 'beginner');
        setAvatarFile(null);
        setModal(current => current === 'profile' ? '' : current);
      } else {
        setUsername('');
        const pending = (() => { try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '{}'); } catch { return {}; } })();
        setSkillLevel(pending.skillLevel || 'beginner');
        setAvatarFile(null);
        const dismissed = localStorage.getItem(`${PENDING_KEY}-dismissed:${session.user.id}`);
        if (!dismissed) setModal('profile');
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
      setUsername(profile.username || '');
      setSkillLevel(profile.skill_level || 'beginner');
      setAvatarFile(null);
      setRemoveAvatar(false);
    }
  }

  function chooseAvatar(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      setError(t('Поддерживаются JPG, PNG, WebP и HEIC.'));
      return;
    }
    if (file.size > MAX_AVATAR_SIZE) {
      setError(t('Исходное изображение должно быть не больше 5 МБ. Сжатие выполняется автоматически.'));
      return;
    }
    setError('');
    setAvatarFile(file);
  }

  async function saveProfile(event) {
    event?.preventDefault();
    const clean = username.trim().replace(/\s+/g, ' ');
    if (!/^[A-Za-z0-9 ]{3,16}$/.test(clean)) {
      setError(t('Никнейм: 3–16 символов. Только A–Z, 0–9 и пробелы, без спецсимволов.'));
      return;
    }
    if (!session?.user?.id) {
      setError(t('Сначала войди в аккаунт.'));
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      let avatar = removeAvatar ? 'pawn' : (profile?.avatar || 'pawn');
      const pendingProfile = (() => { try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '{}'); } catch { return {}; } })();
      const chosenSkill = profile?.skill_level || pendingProfile.skillLevel || skillLevel || 'beginner';
      if (avatarFile) {
        const formData = new FormData();
        formData.append('file', avatarFile, avatarFile.name || 'avatar');
        const { data: processed, error: processingError } = await supabase.functions.invoke('process-avatar', {
          body: formData
        });
        if (processingError) {
          let message = processingError.message;
          try { const payload = await processingError.context?.json(); if (payload?.error) message = payload.error; } catch {}
          throw new Error(message || t('Не удалось обработать фотографию.'));
        }
        if (!processed?.path) throw new Error('Сервер не вернул сохранённый аватар.');
        avatar = processed.path;
      }
      const { error: saveError } = await supabase.from('profiles')
        .upsert({ id: session.user.id, username: clean, avatar, skill_level: chosenSkill, updated_at: new Date().toISOString() }, { onConflict: 'id' });
      if (saveError) {
        if (saveError.code === '23505') throw new Error('Этот никнейм уже занят. Выбери другой.');
        throw saveError;
      }
      const previousAvatar = profile?.avatar;
      if (previousAvatar && previousAvatar !== avatar && /^[0-9a-f-]{36}\/avatar-[0-9a-f-]{36}\.webp$/i.test(previousAvatar)) {
        supabase.storage.from(AVATAR_BUCKET).remove([previousAvatar]).catch(() => {});
      }
      setProfile({ id: session.user.id, username: clean, avatar, skill_level: chosenSkill });
      localStorage.removeItem(PENDING_KEY);
      localStorage.removeItem(`${PENDING_KEY}-dismissed:${session.user.id}`);
      setAvatarFile(null);
      setRemoveAvatar(false);
      setModal('');
    } catch (e) {
      setError(e.message || t('Не удалось сохранить профиль.'));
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
        const { data: { session: currentSession } } = await supabase.auth.getSession();
        if (currentSession?.user?.is_anonymous) {
          const { error: authError } = await supabase.auth.updateUser({
            email: normalizedEmail,
            password,
            data: { skill_level: skillLevel }
          });
          if (authError) throw authError;
          localStorage.setItem(PENDING_KEY, JSON.stringify({ email: normalizedEmail, skillLevel }));
          setPassword('');
          setModal('');
          setNotice('Гостевой аккаунт станет полноценным после подтверждения почты. Твой ID и текущая партия сохранятся.');
        } else {
          const { error: authError } = await supabase.auth.signUp({
            email: normalizedEmail,
            password,
            options: { emailRedirectTo: window.location.origin + window.location.pathname, data: { skill_level: skillLevel } }
          });
          if (authError) throw authError;
          localStorage.setItem(PENDING_KEY, JSON.stringify({ email: normalizedEmail, skillLevel }));
          setPassword('');
          setModal('');
          setNotice('Аккаунт почти готов. Подтверди адрес по ссылке в письме, затем вернись в игру.');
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
          setNotice('Если аккаунт с таким адресом существует, письмо для сброса пароля отправлено.');
        }
      }
    } catch (e) {
      setError(e.message || t('Не удалось выполнить запрос. Попробуй ещё раз.'));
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
      setError(authError.message || t('Не удалось войти через Google.'));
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
      {session?.user && !session.user.is_anonymous ? <>
        {session?.user?.id === OWNER_ID && isOwner && <button className="auth-button auth-admin-button" onClick={onOpenAdmin} title="Администрирование"><ShieldCheck size={14}/> OWNER</button>}
        <button className="auth-account" onClick={() => open('profile')} title={t('Настройки игрового профиля')}>
          <AvatarView avatar={profile?.avatar} />
          <span>{profile?.username || (profileLoading ? t('ЗАГРУЗКА…') : t('ПРОФИЛЬ'))}</span>
        </button>
        <button className="auth-button auth-logout" onClick={logout} disabled={busy} aria-label={t('ВЫЙТИ')}><LogOut size={14}/></button>
      </> : <>
        <button className="auth-button" onClick={() => open('login')}><LogIn size={14}/>{t('ВХОД')}</button>
        <button className="auth-button auth-register" onClick={() => open('register')}><UserPlus size={14}/>{t('РЕГИСТРАЦИЯ')}</button>
      </>}
    </div>

    {notice && !modal && <div className="auth-toast" role="status">{notice}</div>}
    {modal && <div className="auth-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) { if (modal === 'profile' && session?.user?.id) localStorage.setItem(`${PENDING_KEY}-dismissed:${session.user.id}`, '1'); setModal(''); } }}>
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="auth-close" onClick={() => { if (modal === 'profile' && session?.user?.id) localStorage.setItem(`${PENDING_KEY}-dismissed:${session.user.id}`, '1'); setModal(''); setError(''); setNotice(''); }} aria-label={t('Закрыть')} title={t('Закрыть')}><X size={18}/></button>
        <div className="auth-kicker"><ShieldCheck size={14}/> {t('CHESS CHAOS ACCOUNT')}</div>
        <h2 id="auth-title">{modal === 'register' ? t('Создать аккаунт') : modal === 'profile' ? (profile ? t('Игровой профиль') : t('Создай игровой профиль')) : modal === 'reset' ? (recovery ? t('Новый пароль') : t('Восстановление')) : t('С возвращением')}</h2>
        <p>{modal === 'register' ? t('Зарегистрируйся с помощью почты и пароля или Google.') : modal === 'profile' ? t('Этот никнейм и аватар будут отображаться другим игрокам.') : modal === 'reset' ? t('Восстанови доступ к своему аккаунту.') : t('Войди, чтобы продолжить.')}</p>

        {modal === 'profile' ? <form onSubmit={saveProfile}>
          <label className="auth-field"><span>{t('ИГРОВОЙ НИКНЕЙМ')}</span><i><UserRound size={15}/><input value={username} onChange={e => setUsername(e.target.value)} minLength={3} maxLength={16} pattern="[A-Za-z0-9 ]{3,16}" placeholder={t('Твой никнейм')} required/></i></label>
          <label className="auth-field"><span>{t('ТВОЙ ШАХМАТНЫЙ УРОВЕНЬ')}</span><select className="auth-level-select" value={skillLevel} onChange={e => setSkillLevel(e.target.value)}><option value="beginner">{t('Новичок')} · 200 ELO</option><option value="player">{t('Игрок')} · 500 ELO</option><option value="pro">{t('Профи')} · 1000 ELO</option></select></label>
          <div className="auth-avatar-upload">
            <span className="auth-avatar-label">{t('АВАТАР · НЕОБЯЗАТЕЛЬНО')}</span>
            <div className="auth-avatar-row">
              <AvatarView avatar={displayedAvatar} className="auth-avatar-large"/>
              <div className="auth-avatar-actions">
                <label className="auth-file-button">{avatarFile ? t('ИЗМЕНИТЬ ФОТО') : t('ЗАГРУЗИТЬ ИЗОБРАЖЕНИЕ')}<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={chooseAvatar} disabled={busy}/></label>
                <small>{t('JPG, PNG, WebP или HEIC · до 5 МБ. Сжатие выполняется автоматически. Если фото нет — будет пешка.')}</small>
                {(avatarFile || (profile?.avatar && profile.avatar !== 'pawn')) && <button type="button" className="auth-text-button" onClick={() => { setAvatarFile(null); setRemoveAvatar(true); }}>{t('УБРАТЬ ФОТО')}</button>}
              </div>
            </div>
          </div>
          <div className="auth-hint">{t('3–16 символов · A–Z · 0–9 · пробел · без спецсимволов')}</div>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? t('СОХРАНЯЮ…') : t('СОХРАНИТЬ ПРОФИЛЬ')}</button>
        </form> : modal === 'register' ? <form onSubmit={submit}>
          <label className="auth-field"><span>{t('ЭЛЕКТРОННАЯ ПОЧТА')}</span><i><Mail size={15}/><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" required/></i></label>
          <label className="auth-field"><span>{t('ПАРОЛЬ')}</span><i><Lock size={15}/><input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} placeholder={t('Минимум 6 символов')} minLength={6} required/></i></label>
          <label className="auth-field"><span>{t('ТВОЙ ШАХМАТНЫЙ УРОВЕНЬ')}</span><select className="auth-level-select" value={skillLevel} onChange={e => setSkillLevel(e.target.value)}><option value="beginner">{t('Новичок')} · 200 ELO</option><option value="player">{t('Игрок')} · 500 ELO</option><option value="pro">{t('Профи')} · 1000 ELO</option></select></label>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? t('СОЗДАЮ…') : t('СОЗДАТЬ АККАУНТ')}</button>
        </form> : <form onSubmit={submit}>
          {!(modal === 'reset' && recovery) && <label className="auth-field"><span>{t('ЭЛЕКТРОННАЯ ПОЧТА')}</span><i><Mail size={15}/><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" required/></i></label>}
          {(modal !== 'reset' || recovery) && <label className="auth-field"><span>{recovery ? t('НОВЫЙ ПАРОЛЬ') : t('ПАРОЛЬ')}</span><i><Lock size={15}/><input type="password" autoComplete={modal === 'login' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder={t('Минимум 6 символов')} minLength={6} required/></i></label>}
          {modal === 'login' && <button type="button" className="auth-text-button" onClick={() => open('reset')}>{t('Забыли пароль?')}</button>}
          {error && <div className="auth-error" role="alert">{error}</div>}
          {notice && <div className="auth-notice" role="status">{notice}</div>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? t('ПОДОЖДИ…') : modal === 'reset' ? (recovery ? t('СОХРАНИТЬ ПАРОЛЬ') : t('ОТПРАВИТЬ ССЫЛКУ')) : t('ВОЙТИ')}</button>
        </form>}

        {(modal === 'login' || modal === 'register') && <>
          <div className="auth-separator"><span>{t('ИЛИ')}</span></div>
          <button className="auth-google" type="button" disabled={busy} onClick={googleLogin}><b className="google-mark">G</b><span>{modal === 'register' ? t('ЗАРЕГИСТРИРОВАТЬСЯ С GOOGLE') : t('ПРОДОЛЖИТЬ С GOOGLE')}</span></button>
          <div className="auth-switch">{modal === 'register' ? t('Уже есть аккаунт?') : t('Впервые здесь?')} <button onClick={() => open(modal === 'register' ? 'login' : 'register')}>{modal === 'register' ? t('Войти') : t('Регистрация')}</button></div>
        </>}
      </section>
    </div>}
  </>;
}
