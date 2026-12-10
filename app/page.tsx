'use client';
import { useEffect, useState, useRef, type FormEvent } from 'react';
import Office from './office';
import {WorkspaceScope,clearWorkspace} from './workspace-state';
import { access, getClient, rpc, errorMessage, type Access, type Member } from './supabase';
import './access.css';
import './professional.css';

export default function Page() {
  const [state, setState] = useState<Access | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [login, setLogin] = useState(false),
    [admin, setAdmin] = useState(false);
  const sequence = useRef(0);
  const authIdentity=useRef<string|null>(null);
  async function refresh() {
    const id = ++sequence.current;
    try {
      const v = await access();
      if (!v) throw new Error('Execute banco-supabase.sql no SQL Editor.');
      if (id === sequence.current) {
        setState(v);
        setError('');
      }
    } catch (e) {
      if (id === sequence.current) {
        setState(null);
        setError(errorMessage(e));
      }
    } finally {
      if (id === sequence.current) setLoading(false);
    }
  }
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const client = getClient();
      const {
        data: { subscription },
      } = client.auth.onAuthStateChange((event, session) => {
        if (event === 'USER_UPDATED') return;
        const next=session?.user.id||null;
        const changed=authIdentity.current!==next;
        if(changed||event==='SIGNED_OUT'){
          ++sequence.current;
          if(authIdentity.current||event==='SIGNED_OUT')clearWorkspace();
          authIdentity.current=next;
          setState(null);
          setLoading(true);
          setAdmin(false);
        }
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {if(alive)void refresh()},0);
      });
      return () => {
        alive = false;
        ++sequence.current;
        if (timer) clearTimeout(timer);
        subscription.unsubscribe();
      };
    } catch (e) {
      setError(errorMessage(e));
      setLoading(false);
    }
  }, []);
  async function signIn(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { error } = await getClient().auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      setPassword('');
      setLogin(false);
      await refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function signOut() {
    setBusy(true);
    setError('');
    try {
      const { error } = await getClient().auth.signOut({ scope: 'local' });
      if (error) throw error;
      clearWorkspace();
      setAdmin(false);
      setLogin(false);
      setState(null);
      await refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  if (loading)
    return (
      <div className="accessScreen">
        <p>Carregando acesso ao SOS…</p>
      </div>
    );
  if (!state?.can_read || !state?.signed_in || !state.role || login)
    return (
      <div className="accessScreen">
        <section className="accessPanel">
          <img src="/sharks-9199.png" alt="Escudo Sharks" />
          <h1>Sharks Organization System</h1>
          {state?.signed_in && !state.can_read ? (
            <>
              <p>Conta autenticada, mas ainda sem autorização da equipe.</p>
              <button className="primary" onClick={() => void signOut()} disabled={busy}>
                Sair
              </button>
            </>
          ) : (
            <form onSubmit={signIn}>
              <label>
                E-mail
                <input
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label>
                Senha
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <button className="primary" disabled={busy}>
                {busy ? 'Entrando…' : 'Entrar'}
              </button>
              {state?.can_read && (
                <button type="button" onClick={() => setLogin(false)}>
                  Voltar à consulta
                </button>
              )}
            </form>
          )}
          {error && <p role="alert">{error}</p>}
          <button
            onClick={() => {
              setLoading(true);
              void refresh();
            }}
          >
            Atualizar acesso
          </button>
        </section>
      </div>
    );
  return (
    <>
      <div className="accessBar sosAccountBar">
        <div className="sosAccountBrand"><span>SOS Robot</span><small>Ambiente interno da Sharks</small></div>
        <details className="sosAccountMenu">
          <summary><span className="sosAccountAvatar">{(state.email||'V').slice(0,1).toUpperCase()}</span><span><b>{state.role==='admin'?'Administrador':state.can_edit?'Integrante':'Visitante'}</b><small>{state.email||'Somente consulta'}</small></span><span className="sosAccountChevron">⌄</span></summary>
          <div className="sosAccountActions">
          <button disabled={busy} onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');void refresh()}}>Atualizar acesso</button>
          {state.role === 'admin' && <button onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');setAdmin(v=>!v)}}>{admin?'Voltar ao SOS':'Administradores e acesso'}</button>}
          {state.signed_in?<button disabled={busy} onClick={()=>void signOut()}>Sair</button>:<button onClick={()=>setLogin(true)}>Entrar</button>}
          </div>
        </details>
      </div>
      {error && <p role="alert">{error}</p>}
      {admin && state.role === 'admin' ? (
        <Admin
          currentEmail={state.email}
          initialPublic={state.public_read}
          onChange={() => void refresh()}
        />
      ) : (
        <WorkspaceScope key={(state.email||'visitor')+':'+state.role} account={(state.email||'visitor')+':'+state.role}><Office canEdit={state.can_edit} isAdmin={state.role === 'admin'} /></WorkspaceScope>
      )}
    </>
  );
}
function Admin({
  currentEmail,
  initialPublic,
  onChange,
}: {
  currentEmail: string | null;
  initialPublic: boolean;
  onChange: () => void;
}) {
  const [members, setMembers] = useState<Member[]>([]),
    [email, setEmail] = useState(''),
    [newEmail, setNewEmail] = useState(''),
    [newPassword, setNewPassword] = useState(''),
    [newRole, setNewRole] = useState<'member' | 'admin'>('member'),
    [showPassword, setShowPassword] = useState(false),
    [publicRead, setPublicRead] = useState(initialPublic),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [audit, setAudit] = useState<{ revision: number; saved_at: string; actor: string | null }[]>([]);
  async function load() {
    try {
      setMembers(await rpc<Member[]>('sharks_members'));
    } catch (e) {
      setMessage(errorMessage(e));
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function act(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setMessage('');
    try {
      await action();
      await load();
      setMessage(success);
    } catch (e) {
      setMessage(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function createAccount(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (newPassword.length < 8 || new TextEncoder().encode(newPassword).length > 72) {
      setMessage('Use uma senha com pelo menos 8 caracteres e no máximo 72 bytes.');
      return;
    }
    if (newRole === 'admin' && !confirm('Criar esta conta com permissões administrativas?')) return;
    const address = newEmail.trim().toLowerCase();
    const password = newPassword;
    setNewPassword('');
    setShowPassword(false);
    await act(async () => {
      const { data: sessionData, error: sessionError } = await getClient().auth.getSession();
      if (sessionError || !sessionData.session) throw new Error('Entre novamente no SOS.');
      const { data, error } = await getClient().functions.invoke('sos-create-user', {
        body: { email: address, password, role: newRole },
        headers: { Authorization: 'Bearer ' + sessionData.session.access_token },
      });
      if (error) {
        let detail = 'Não foi possível criar a conta. Confira a lista de usuários e tente novamente.';
        try {
          const response = error.context;
          if (response instanceof Response) {
            const body = await response.json();
            if (typeof body?.error === 'string') detail = body.error;
          }
        } catch {}
        await load();
        throw new Error(detail);
      }
      if (!data?.ok) throw new Error(data?.error || 'Não foi possível confirmar a criação da conta.');
      setNewEmail('');
      setNewRole('member');
    }, 'Conta criada e autorizada. O novo usuário já pode entrar no SOS.');
  }
  async function changeRole(m: Member) {
    const role = m.role === 'admin' ? 'member' : 'admin';
    if (
      !confirm(
        'Alterar a função de ' +
          m.email +
          ' para ' +
          (role === 'admin' ? 'administrador' : 'integrante') +
          '?',
      )
    )
      return;
    await act(async () => {
      try {
        await rpc('sharks_change_role', { p_user_id: m.user_id, p_role: role });
      } catch (e) {
        if (errorMessage(e).includes('sharks_change_role'))
          throw new Error(
            'Ative a gestão de administradores no Supabase executando supabase/administradores.sql.',
          );
        throw e;
      }
      onChange();
    }, 'Função atualizada.');
  }
  return (
    <div className="accessScreen">
      <section className="accessPanel adminPanel">
        <h1>Administradores e acesso</h1>
        <p className="adminIntro">Integrantes podem criar e editar os registros de trabalho, incluindo tarefas, CAD e documentos. Exclusões, gestão de contas e ajustes administrativos do ponto ficam reservados aos administradores.</p>
        <div className="adminCreateCard">
          <h2>Criar usuário</h2>
          <p>O usuário receberá acesso imediato com o e-mail e a senha definidos. Confira o endereço antes de confirmar.</p>
          <form onSubmit={createAccount} aria-busy={busy} autoComplete="off">
            <label>
              E-mail
              <input type="email" autoComplete="off" required maxLength={254} placeholder="nome@exemplo.com" value={newEmail} onChange={e => setNewEmail(e.target.value)} disabled={busy} />
            </label>
            <label>
              Senha inicial
              <div className="adminPasswordField">
                <input type={showPassword ? 'text' : 'password'} autoComplete="new-password" required minLength={8} maxLength={72} placeholder="Mínimo de 8 caracteres" value={newPassword} onChange={e => setNewPassword(e.target.value)} disabled={busy}/>
                <button type="button" onClick={() => setShowPassword(v => !v)} aria-pressed={showPassword} disabled={busy}>{showPassword ? 'Ocultar' : 'Mostrar'}</button>
              </div>
            </label>
            <label>
              Nível de acesso
              <select value={newRole} onChange={e => setNewRole(e.target.value as 'member' | 'admin')} disabled={busy}>
                <option value="member">Integrante (criar e editar registros)</option>
                <option value="admin">Administrador</option>
              </select>
            </label>
            <button className="primary" type="submit" disabled={busy}>{busy ? 'Processando…' : 'Criar usuário'}</button>
          </form>
        </div>
        {message && <p className="adminFeedback" role="status" aria-live="polite">{message}</p>}
        <h2>Autorizar conta existente</h2>
        <p>Se a conta já existe no Supabase, autorize seu acesso sem alterar a senha.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act(async () => {
              await rpc('sharks_grant_member', { p_email: email });
              setEmail('');
            }, 'Integrante autorizado.');
          }}
        >
          <label>
            E-mail do integrante
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="primary" disabled={busy}>
            Autorizar integrante
          </button>
        </form>
        <h2>Integrantes autorizados</h2>
        {members.map((m) => (
          <div className="memberLine" key={m.user_id}>
            <span>
              {m.email} · {m.role === 'admin' ? 'Administrador' : 'Integrante'}
            </span>
            <button disabled={busy || m.email === currentEmail} onClick={() => void changeRole(m)}>
              {m.role === 'admin' ? 'Tornar integrante' : 'Tornar admin'}
            </button>
            {m.role === 'member' && (
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm('Remover acesso deste integrante?'))
                    void act(
                      () => rpc('sharks_revoke_member', { p_user_id: m.user_id }),
                      'Acesso removido.',
                    );
                }}
              >
                Remover
              </button>
            )}
          </div>
        ))}
        <h2>Visibilidade</h2>
        <p>O SOS é interno ao RoboTeam. Desative a consulta pública caso esteja ativa.</p>
        <label>
          <input
            type="checkbox"
            checked={publicRead}
            disabled={busy || !publicRead}
            onChange={(e) => {
              const v = e.target.checked;
              if (v) return;
              void act(async () => {
                await rpc('sharks_set_public', { p_public: v });
                setPublicRead(v);
                onChange();
              }, 'Visibilidade atualizada.');
            }}
          />{' '}
          Permitir consulta pública de todo o painel
        </label>
        <h2>Auditoria</h2>
        <button
          disabled={busy}
          onClick={() =>
            void act(
              async () =>
                setAudit(
                  await rpc<{ revision: number; saved_at: string; actor: string | null }[]>(
                    'sharks_audit_list',
                  ),
                ),
              'Histórico atualizado.',
            )
          }
        >
          Ver últimas alterações
        </button>
        {audit.map((a) => (
          <div className="memberLine" key={a.revision}>
            <span>
              Rev. {a.revision} · {a.actor || 'Conta removida'} ·{' '}
              {new Date(a.saved_at).toLocaleString('pt-BR')}
            </span>
          </div>
        ))}

      </section>
    </div>
  );
}
