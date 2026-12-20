import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { ArrowLeft, ShieldCheck, KeyRound, Search, Ban, Award, RefreshCw, History, Copy, LockKeyhole } from 'lucide-react';

const OWNER_ID = 'b8a5b2e7-4fd2-4ce7-8e2a-0e67c4e82315';

export default function AdminPanel({ onBack }) {
  const [loading, setLoading] = useState(true);
  const [owner, setOwner] = useState(false);
  const [factor, setFactor] = useState(null);
  const [enrollment, setEnrollment] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [unlockedUntil, setUnlockedUntil] = useState(0);
  const [pendingAction, setPendingAction] = useState(null);
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState('');
  const [banHours, setBanHours] = useState('');
  const [audit, setAudit] = useState([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data: status, error: statusError } = await supabase.functions.invoke('admin-console', { body: { action: 'owner_status' } });
        if (statusError) throw statusError;
        if (!alive) return;
        setOwner(Boolean(status?.owner));
        if (!status?.owner) return;
        const { data, error: factorError } = await supabase.auth.mfa.listFactors();
        if (factorError) throw factorError;
        const verified = (data?.totp || []).find(item => item.status === 'verified');
        setFactor(verified || null);
        if (verified) {
          const { data: sessionStatus } = await supabase.functions.invoke('admin-console', { body: { action: 'session_status' } });
          if (sessionStatus?.validForSeconds > 0) setUnlockedUntil(Date.now() + sessionStatus.validForSeconds * 1000);
        } else {
          setNotice('Сначала привяжи Google Authenticator. QR-код и секрет будут показаны только здесь.');
        }
      } catch (e) {
        if (alive) setError(e.message || 'Не удалось проверить административный доступ.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  async function beginEnrollment() {
    setError(''); setNotice('');
    const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Chess Chaos OWNER' });
    if (enrollError) { setError(enrollError.message); return; }
    setEnrollment(data);
  }

  async function execute(payload) {
    setError(''); setNotice('');
    const { data, error: actionError } = await supabase.functions.invoke('admin-console', { body: payload });
    if (actionError) {
      let detail = actionError.message;
      try {
        const response = actionError.context;
        const body = await response?.json();
        if (body?.error === 'MFA_REQUIRED') {
          setPendingAction(payload);
          setCode('');
          setNotice('Минута подтверждения истекла. Введи новый код, чтобы выполнить это действие.');
          return;
        }
        if (body?.error) detail = body.error;
      } catch {}
      throw new Error(detail || 'Административная операция не выполнена.');
    }
    return data;
  }

  async function verifyCode(event) {
    event?.preventDefault();
    if (!factor && !enrollment?.id) return;
    if (!/^\d{6}$/.test(code)) { setError('Нужно ввести 6 цифр.'); return; }
    setError(''); setNotice('');
    const factorId = factor?.id || enrollment.id;
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (verifyError) { setError(verifyError.message || 'Неверный код.'); return; }
    setFactor({ id: factorId, status: 'verified', friendly_name: 'Chess Chaos OWNER' });
    setEnrollment(null);
    setUnlockedUntil(Date.now() + 60000);
    setCode('');
    setNotice('Подтверждено. Административные действия доступны в течение 60 секунд.');
    if (pendingAction) {
      const action = pendingAction;
      setPendingAction(null);
      try { await execute(action); await refreshAfter(action); } catch (e) { setError(e.message); }
    } else {
      try { await execute({ action: 'audit' }).then(data => setAudit(data?.entries || [])); } catch (e) { setError(e.message); }
    }
  }

  async function run(payload) {
    if (!unlockedUntil || Date.now() >= unlockedUntil) {
      setPendingAction(payload);
      setCode('');
      setNotice('Для следующего действия требуется новый код Google Authenticator.');
      return;
    }
    try {
      await execute(payload);
      await refreshAfter(payload);
    } catch (e) { setError(e.message); }
  }

  async function refreshAfter(payload) {
    if (payload.action === 'lookup') {
      const { data } = await supabase.functions.invoke('admin-console', { body: { action: 'lookup', query: payload.query } });
      if (data?.users) setUsers(data.users);
    }
    if (payload.action === 'audit') {
      const { data } = await supabase.functions.invoke('admin-console', { body: { action: 'audit' } });
      setAudit(data?.entries || []);
    }
    if (['set_title', 'remove_title', 'ban', 'unban'].includes(payload.action)) {
      setNotice('Операция выполнена.');
      if (selected) {
        const { data } = await supabase.functions.invoke('admin-console', { body: { action: 'lookup', query: selected.username } });
        setUsers(data?.users || []);
      }
    }
  }

  async function searchUsers(event) {
    event.preventDefault();
    await run({ action: 'lookup', query });
  }

  if (loading) return <section className="admin-screen"><p>Проверяем права владельца…</p></section>;
  if (!owner) return <section className="admin-screen"><div className="admin-card"><ShieldCheck/><h2>{error ? 'Не удалось проверить доступ' : 'Доступ запрещён'}</h2><p>{error || 'Этот аккаунт не является владельцем Chess Chaos.'}</p><button onClick={onBack}>НАЗАД</button></div></section>;

  const needsCode = Boolean(factor) && (!unlockedUntil || Date.now() >= unlockedUntil || pendingAction);
  return <section className="admin-screen">
    <div className="admin-heading">
      <button className="admin-back" onClick={onBack}><ArrowLeft size={16}/> НАЗАД</button>
      <div className="admin-eyebrow"><ShieldCheck size={14}/> OWNER CONTROL CENTER</div>
      <h1>Администрирование</h1>
      <p>Привилегии закреплены за твоим UUID, а не за никнеймом.</p>
    </div>

    {!factor && !enrollment && <div className="admin-card">
      <div className="admin-card-title"><KeyRound/> Защита Google Authenticator</div>
      <p>Привяжи TOTP-аутентификатор один раз. Секрет генерируется Supabase Auth и не отправляется в чат или GitHub.</p>
      <button className="admin-primary" onClick={beginEnrollment}>СОЗДАТЬ ПРИВЯЗКУ</button>
    </div>}

    {enrollment && <div className="admin-card">
      <div className="admin-card-title"><KeyRound/> Привязка аутентификатора</div>
      <p>Отсканируй QR-код в Google Authenticator, затем введи текущий шестизначный код.</p>
      <img className="admin-qr" alt="QR-код для Google Authenticator" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(enrollment.totp.qr_code)}`}/>
      <div className="admin-secret"><code>{enrollment.totp.secret}</code><button onClick={() => navigator.clipboard.writeText(enrollment.totp.secret)} aria-label="Скопировать секрет"><Copy size={15}/></button></div>
      <form className="admin-code-form" onSubmit={verifyCode}>
        <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000"/>
        <button className="admin-primary" type="submit">ПОДТВЕРДИТЬ</button>
      </form>
    </div>}

    {factor && <div className="admin-card">
      <div className="admin-card-title"><LockKeyhole/> Защита владельца <span className="admin-status">TOTP ПОДКЛЮЧЁН</span></div>
      {needsCode ? <>
        <p>{pendingAction ? 'Подтверди действие новым кодом.' : 'Введи код для входа в административную панель.'} После проверки следующие действия в течение 60 секунд не потребуют повторного кода.</p>
        <form className="admin-code-form" onSubmit={verifyCode}>
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000"/>
          <button className="admin-primary" type="submit">ПОДТВЕРДИТЬ</button>
        </form>
      </> : <p>Сессия подтверждена. Следующий код понадобится после истечения 60 секунд.</p>}
    </div>}

    {factor && <div className="admin-workspace">
      <div className="admin-card">
        <div className="admin-card-title"><Search/> Игроки</div>
        <form className="admin-search" onSubmit={searchUsers}>
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Никнейм игрока" minLength={2}/>
          <button aria-label="Найти игрока"><Search size={16}/></button>
        </form>
        <div className="admin-users">{users.map(player => <div className={'admin-user '+(selected?.id===player.id?'selected':'')} key={player.id}>
          <button className="admin-user-select" onClick={() => setSelected(player)}><b>{player.username}</b><small>{player.skill_level || '—'} · {player.id.slice(0,8)}…</small></button>
          <div className="admin-user-actions">
            <button onClick={() => {setSelected(player);run({action:'set_title',userId:player.id,title:'GM'})}}>GM</button>
            <button onClick={() => {setSelected(player);run({action:'set_title',userId:player.id,title:'IM'})}}>IM</button>
            <button onClick={() => {setSelected(player);run({action:'remove_title',userId:player.id})}}>×</button>
          </div>
          <div className="admin-user-actions">
            <button className="danger" onClick={() => setSelected(player)}><Ban size={13}/> БАН</button>
            <button onClick={() => {setSelected(player);run({action:'unban',userId:player.id})}}><RefreshCw size={13}/> РАЗБАН</button>
          </div>
        </div>)}</div>
        {selected && <div className="admin-ban-fields">
          <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Причина бана"/>
          <input type="number" min="1" value={banHours} onChange={e => setBanHours(e.target.value)} placeholder="Часы (пусто — навсегда)"/>
          <button className="admin-primary" type="button" onClick={() => {
            if (window.confirm(`Заблокировать ${selected.username}? Пустое поле срока означает постоянный бан.`)) {
              run({action:'ban',userId:selected.id,reason:reason || 'Нарушение правил',hours:banHours ? Number(banHours) : null});
            }
          }}>ПОДТВЕРДИТЬ БАН</button>
        </div>}
      </div>
      <div className="admin-card">
        <div className="admin-card-title"><History/> Журнал операций</div>
        <button className="admin-secondary" onClick={() => run({action:'audit'})}>ОБНОВИТЬ ЖУРНАЛ</button>
        <div className="admin-audit">{audit.map(item => <div key={item.id}><b>{item.action}</b><small>{item.target_user_id || '—'} · {new Date(item.created_at).toLocaleString()}</small></div>)}</div>
      </div>
    </div>}

    {error && <div className="admin-error" role="alert">{error}</div>}
    {notice && <div className="admin-notice" role="status">{notice}</div>}
    <div className="admin-footnote">Каждая привилегированная операция проверяется на сервере. Локальная видимость панели не даёт прав доступа.</div>
  </section>;
}
