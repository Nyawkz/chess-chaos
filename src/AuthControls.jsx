import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { LogIn, UserPlus, LogOut, X, Mail, Lock, UserRound, ShieldCheck } from 'lucide-react';

export default function AuthControls() {
  const [session, setSession] = useState(null);
  const [modal, setModal] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [recovery, setRecovery] = useState(false);
  const googleEnabled = import.meta.env.VITE_GOOGLE_OAUTH_ENABLED === 'true';

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'PASSWORD_RECOVERY') {
        setRecovery(true);
        setModal('reset');
        setError('');
        setNotice('');
      }
      if (event === 'SIGNED_IN') {
        setModal('');
        setPassword('');
        setError('');
        setNotice('');
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  function open(which) {
    setModal(which);
    setError('');
    setNotice('');
    setPassword('');
    setRecovery(false);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (modal === 'register') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin + window.location.pathname }
        });
        if (authError) throw authError;
        if (data.session) setModal('');
        else setNotice('Проверь почту и перейди по ссылке подтверждения, чтобы активировать аккаунт.');
      } else if (modal === 'login') {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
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
      setError(e.message || 'Вход через Google пока не настроен.');
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    const { error: authError } = await supabase.auth.signOut();
    if (authError) setError(authError.message);
    setBusy(false);
  }

  return <>
    <div className="auth-controls">
      {session?.user ? <>
        <span className="auth-user" title={session.user.email}><UserRound size={14}/><span>{session.user.email}</span></span>
        <button className="auth-button auth-logout" onClick={logout} disabled={busy}><LogOut size={14}/> ВЫЙТИ</button>
      </> : <>
        <button className="auth-button" onClick={() => open('login')}><LogIn size={14}/> ВХОД</button>
        <button className="auth-button auth-register" onClick={() => open('register')}><UserPlus size={14}/> РЕГИСТРАЦИЯ</button>
      </>}
    </div>
    {modal && <div className="auth-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setModal(''); }}>
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="auth-close" onClick={() => setModal('')} aria-label="Закрыть"><X size={18}/></button>
        <div className="auth-kicker"><ShieldCheck size={14}/> CHESS CHAOS ACCOUNT</div>
        <h2 id="auth-title">{modal === 'register' ? 'Создать аккаунт' : modal === 'reset' ? (recovery ? 'Новый пароль' : 'Восстановление') : 'С возвращением'}</h2>
        <p>{modal === 'register' ? 'Сохраняй свой профиль и готовься к онлайн-партиям.' : modal === 'reset' ? 'Восстанови доступ к своему аккаунту.' : 'Войди, чтобы продолжить.'}</p>
        <form onSubmit={submit}>
          {!(modal === 'reset' && recovery) && <label className="auth-field"><span>ЭЛЕКТРОННАЯ ПОЧТА</span><i><Mail size={15}/><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" required/></i></label>}
          {(modal !== 'reset' || recovery) && <label className="auth-field"><span>{recovery ? 'НОВЫЙ ПАРОЛЬ' : 'ПАРОЛЬ'}</span><i><Lock size={15}/><input type="password" autoComplete={modal === 'register' || recovery ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="Минимум 6 символов" minLength={6} required/></i></label>}
          {modal === 'login' && <button type="button" className="auth-text-button" onClick={() => open('reset')}>Забыли пароль?</button>}
          {error && <div className="auth-error" role="alert">{error}</div>}
          {notice && <div className="auth-notice" role="status">{notice}</div>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'ПОДОЖДИ…' : modal === 'register' ? 'СОЗДАТЬ АККАУНТ' : modal === 'reset' ? (recovery ? 'СОХРАНИТЬ ПАРОЛЬ' : 'ОТПРАВИТЬ ССЫЛКУ') : 'ВОЙТИ'}</button>
        </form>
        {modal !== 'reset' && <>
          <div className="auth-separator"><span>ИЛИ</span></div>
          <button className="auth-google" type="button" disabled={!googleEnabled || busy} onClick={googleLogin} title={googleEnabled ? 'Войти через Google' : 'Сначала нужно добавить Google OAuth Client ID и Secret в настройках Supabase'}>G <span>{googleEnabled ? 'ВХОД ЧЕРЕЗ GOOGLE' : 'GOOGLE OAUTH НЕ НАСТРОЕН'}</span></button>
        </>}
        {modal !== 'reset' && <div className="auth-switch">{modal === 'register' ? 'Уже есть аккаунт?' : 'Впервые здесь?'} <button onClick={() => open(modal === 'register' ? 'login' : 'register')}>{modal === 'register' ? 'Войти' : 'Регистрация'}</button></div>}
      </section>
    </div>}
  </>;
}
