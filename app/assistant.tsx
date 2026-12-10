'use client';
import {useWorkspaceState} from './workspace-state';
import { useState, useRef } from 'react';
import { Bot, X, Send } from 'lucide-react';
import { examples, interpret, type Reply } from './assistant-model';
import { getClient } from './supabase';
import type { Board } from './model';
import './sos.css';
type Message = { who: 'Você' | 'SOS'; text: string };
export default function Assistant({
  board,
  revision,
  disabled,
  save,
}: {
  board: Board;
  revision: number;
  disabled: boolean;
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
    [ai, A] = useState(false);
  const lock = useRef(false);
  const append = (who: Message['who'], text: string) => M((old) => [...old.slice(-49), { who, text }]);
  async function send(raw: string) {
    if (!raw.trim() || lock.current || disabled || pending) return;
    lock.current = true;
    B(true);
    I('');
    append('Você', raw);
    try {
      let command = raw;
      if (ai) {
        try {
          const { data, error } = await getClient().functions.invoke('sos-assistant', {
            body: { message: raw },
          });
          if (error || typeof data?.command !== 'string' || !data.command.trim()) throw new Error();
          command = data.command;
          append('SOS', 'Comando interpretado: ' + command);
        } catch {
          append('SOS', 'IA externa indisponível. Usando o assistente local.');
        }
      }
      const reply = interpret(command, board);
      append('SOS', reply.text);
      if (reply.item || reply.goal) P({ reply, revision });
    } catch {
      append('SOS', 'Não consegui interpretar o comando. Use um exemplo.');
    } finally {
      lock.current = false;
      B(false);
    }
  }
  async function apply() {
    if (!pending || disabled || lock.current) return;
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
                    'Apenas o texto digitado será enviado ao Gemini. Não inclua dados pessoais, segredos ou informações confidenciais. Continuar?',
                  )
                )
                  return;
                A(e.target.checked);
              }}
            />{' '}
            IA externa opcional (Gemini)
          </label>
          <div className="sos-messages" role="log" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={m.who === 'Você' ? 'sos-user' : 'sos-bot'}>
                <small>{m.who}</small>
                <p>{m.text}</p>
              </div>
            ))}
          </div>
          {pending && (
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
              placeholder="O que vamos organizar?"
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
