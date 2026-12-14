'use client';
import {useWorkspaceState} from './workspace-state';
import { useState, useRef } from 'react';
import { Bot, X, Send } from 'lucide-react';
import { examples, interpret, type Reply } from './assistant-model';
import { getClient } from './supabase';
import type { Board } from './model';
import './sos.css';
type Message = { who: 'Você' | 'SOS'; text: string; external?: boolean };
export default function Assistant({
  board,
  revision,
  disabled,
  canEdit,
  save,
}: {
  board: Board;
  revision: number;
  disabled: boolean;
  canEdit: boolean;
  save: (b: Board) => Promise<boolean>;
}) {
  const [open, O] = useWorkspaceState('assistant.open',false),
    [input, I] = useWorkspaceState('assistant.input',''),
    [messages, M] = useWorkspaceState<Message[]>('assistant.messages',[
      {
        who: 'SOS',
        text: 'Sou o assistente do SOS. Posso consultar o painel e preparar alterações. Nenhuma alteração é salva sem sua confirmação.',
      },
    ]),
    [pending, P] = useWorkspaceState<{ reply: Reply; revision: number } | null>('assistant.pending',null),
    [busy, B] = useState(false),
    [ai, A] = useWorkspaceState('assistant.geminiConsent',false),[provider,Provider]=useState(''),[remaining,R]=useState<number|null>(null);
  const lock = useRef(false);
  const append = (who: Message['who'], text: string, external=false) => M((old) => [...old.slice(-49), { who, text, external }]);
  async function send(raw: string) {
    if (!raw.trim() || lock.current || disabled || pending) return;
    lock.current = true;
    B(true);
    I('');
    append('Você', raw,ai);
    try {
      let command = raw;
      if (ai) {
        try {
          const {data:{session}}=await getClient().auth.getSession();
          if(!session?.access_token)throw Error('Entre no SOS novamente.');
          const history=messages.filter(m=>m.external).slice(-6).map(m=>({role:m.who==='Você'?'user':'assistant',content:m.text.slice(0,1000)}));
          const response=await fetch('/api/assistant/',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({message:raw,history}),signal:AbortSignal.timeout(30000)});
          const data=await response.json();
          if(!response.ok)throw Error(typeof data.error==='string'?data.error:'IA indisponível.');
          Provider('Gemini 3.1 Flash Lite');R(typeof data.remaining==='number'?data.remaining:null);
          if(data.kind==='reply'&&typeof data.text==='string'){append('SOS',data.text,true);return}
          if(data.kind!=='command'||typeof data.command!=='string'||!data.command.trim())throw Error('Resposta inválida.');
          command=data.command;
        } catch(e) {
          Provider('');
          append('SOS',(e instanceof Error?e.message:'IA indisponível.')+' Vou tentar interpretar seu pedido localmente.');
        }
      }
      const reply = interpret(command, board);
      append('SOS', reply.text);
      if (reply.item || reply.goal) {
        if (!canEdit) append('SOS', 'Como integrante, você pode consultar o SOS, mas não pode criar ou alterar registros pela IA.');
        else P({ reply, revision });
      }
    } catch {
      append('SOS', 'Não consegui interpretar o comando. Use um exemplo.');
    } finally {
      lock.current = false;
      B(false);
    }
  }
  async function apply() {
    if (!canEdit || !pending || disabled || lock.current) return;
    if (pending.revision !== revision) {
      P(null);
      append('SOS', 'O painel foi atualizado. Envie o pedido novamente para evitar sobrescrita.');
      return;
    }
    lock.current = true;
    B(true);
    try {
      const { item, goal } = pending.reply;
      const next = item
        ? {
            ...board,
            items: board.items.some((i) => i.id === item.id)
              ? board.items.map((i) => (i.id === item.id ? item : i))
              : [...board.items, item],
          }
        : { ...board, goal: goal! };
      const ok = await save(next);
      if (ok) {
        append('SOS', 'Alteração salva no Supabase.');
        P(null);
      } else append('SOS', 'Não foi possível salvar. Confira o aviso no painel.');
    } finally {
      B(false);
      lock.current = false;
    }
  }
  return (
    <>
      <button className="sos-launch" aria-label="Abrir assistente SOS" onClick={() => O(!open)}>
        <Bot size={22} /> <span>Assistente SOS</span>
      </button>
      {open && (
        <section className="sos-chat" aria-label="Assistente SOS">
          <header>
            <strong>
              <Bot size={20} /> Assistente SOS
            </strong>
            <button onClick={() => O(false)} aria-label="Fechar assistente">
              <X />
            </button>
          </header>
          <label className="sos-ai">
            <input
              type="checkbox"
              checked={ai}
              disabled={busy || !!pending}
              onChange={(e) => {
                if (
                  e.target.checked &&
                  !confirm(
                    'Suas mensagens e respostas recentes da IA serão enviadas ao provedor Gemini. No plano gratuito, o Google pode usar esse conteúdo para melhorar seus produtos. O painel, arquivos e dados de outros integrantes não são enviados automaticamente. Não inclua informações pessoais ou confidenciais. Ativar?',
                  )
                )
                  return;
                A(e.target.checked);
              }}
            />{' '}
            Modo IA · Gemini 3.1 Flash Lite
          </label>
          <div className="sos-ai-status" role="status">{ai?(provider?provider+(remaining===null?'':' · até '+remaining+' pedidos restantes hoje'):'IA ativada · aguardando mensagem'):'Modo local · ative a IA acima para conversar livremente'}</div><div className="sos-messages" role="log" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={m.who === 'Você' ? 'sos-user' : 'sos-bot'}>
                <small>{m.who}</small>
                <p>{m.text}</p>
              </div>
            ))}
          </div>
          {busy&&<div className="sos-ai-status" role="status">Assistente processando…</div>}
          {canEdit && pending && (
            <div className="sos-preview">
              <b>Confirmar alteração</b>
              {pending.reply.item ? (
                Object.entries(pending.reply.item)
                  .filter(
                    ([k, v]) =>
                      k !== 'id' && !(k === 'area' && pending.reply.item?.section === 'Competição') && v,
                  )
                  .map(([k, v]) => (
                    <div key={k}>
                      <small>
                        {(
                          {
                            section: 'Seção',
                            title: 'Título',
                            area: 'Área',
                            owner: 'Responsável',
                            status: 'Etapa',
                            date: 'Data',
                            week: 'Semana',
                            start: 'Início',
                            end: 'Fim',
                            note: 'Detalhes',
                            unit: 'Subsistema (ID)',
                            version: 'Versão',
                            environment: 'Ambiente',
                            cost: 'Custo',
                            fix: 'Correção',
                          } as Record<string, string>
                        )[k] || k}
                        :{' '}
                      </small>
                      {v}
                    </div>
                  ))
              ) : (
                <p>{pending.reply.goal}</p>
              )}
              <div className="sos-actions">
                <button
                  disabled={busy}
                  onClick={() => {
                    P(null);
                    append('SOS', 'Alteração cancelada.');
                  }}
                >
                  Cancelar
                </button>
                <button className="primary" disabled={busy || disabled} onClick={() => void apply()}>
                  Confirmar e salvar
                </button>
              </div>
            </div>
          )}
          <details className="sos-examples">
            <summary>Exemplos de comandos</summary>
            {examples.map((e) => (
              <button key={e} disabled={busy || !!pending || disabled} onClick={() => I(e)}>
                {e}
              </button>
            ))}
          </details>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
          >
            <input
              aria-label="Mensagem"
              placeholder="Pergunte ou peça uma ação…"
              value={input}
              maxLength={1000}
              disabled={busy || !!pending || disabled}
              onChange={(e) => I(e.target.value)}
            />
            <button
              className="primary"
              aria-label="Enviar"
              disabled={busy || !!pending || disabled || !input.trim()}
            >
              <Send size={18} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
