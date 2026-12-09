'use client';
import { useState, useEffect, useRef } from 'react';
import { readBoard, saveBoard, BoardError, errorMessage } from './supabase';
import { Eisenhower, Moscow, Tournaments } from './team-tools';
import {
  ListOrdered,
  Contact,
  Boxes,
  Wrench,
  GraduationCap,
  ChartGantt,
  Table2,
  LayoutDashboard,
  PanelsTopLeft,
  CalendarDays,
  FlaskConical,
  Users,
  Package,
  Flag,
  Plus,
  ChevronRight,
  Target,
  Activity,
  CheckCheck,
  Clock3,
  Menu,
  X,
  Pencil,
  SlidersHorizontal,
  Search,
  BookOpen,
  MapPin,
} from 'lucide-react';
import { Gantt, Matrix, gantt, matrix } from './planning';
import { Scouting } from './scouting';
import { Skills, Readiness } from './operations';
import Assistant from './assistant';
import { RobotOverview } from './robot-overview';
import {
  quadrants,
  priorities,
  linkError,
  taskLinks,
  gut,
  fmea,
  options,
  areas,
  sections,
  stages,
  monday,
  type Item,
  type Board,
} from './model';
const pages = ['Visão geral', ...sections],
  icons = [
    LayoutDashboard,
    PanelsTopLeft,
    CalendarDays,
    FlaskConical,
    Users,
    Package,
    Flag,
    Boxes,
    Wrench,
    GraduationCap,
    Package,
    BookOpen,
  ];
const day = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const fmt = (d: string, style: Intl.DateTimeFormatOptions) =>
  new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', style);
const short = (d: string) =>
  fmt(d, { day: '2-digit', month: 'short' }).replace(' de ', ' ').replace('.', '');
export default function Office({ canEdit, isAdmin }: { canEdit: boolean; isAdmin: boolean }) {
  const [page, P] = useState(pages[0]),
    [board, B] = useState<Board | null>(null),
    [revision, R] = useState(0),
    [err, E] = useState(''),
    [busy, S] = useState(false),
    [menu, M] = useState(false),
    [edit, setEdit] = useState<Item | null>(null),
    [goal, G] = useState(false),
    [filter, A] = useState('Todas'),
    [query, Q] = useState(''),
    [step, Step] = useState('Todas'),
    [goalText, GT] = useState(''),
    [week, W] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const latestRevision = useRef(-1);
  const saving = useRef(false);
  const [conflict, C] = useState(false);
  const formRevision = useRef(-1);
  function F(item: Item | null) {
    if (!item) C(false);
    else if (!edit) formRevision.current = revision;
    setEdit(item);
  }
  async function refresh() {
    try {
      const j = await readBoard();
      if (j.revision >= latestRevision.current) {
        latestRevision.current = j.revision;
        B(j.data);
        R(j.revision);
      }
    } catch (e) {
      E(errorMessage(e));
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    if (edit || goal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [edit, goal]);
  useEffect(() => {
    if (edit || goal || busy) return;
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  }, [edit, goal, busy]);
  function nav(p: string) {
    setPriority('');
    P(p);
    Step('Todas');
    A('Todas');
    Q('');
    M(false);
  }
  const planning = page === gantt || page === matrix || page === 'MoSCoW' || page === 'Eisenhower';
  const isStaff = page === 'Técnicos';
  const section = planning ? 'Tarefas' : isStaff ? 'Pessoas' : page;
  const tournament = page === 'Competição';
  const displayPage = tournament ? 'Torneios' : page;
  const [priority, setPriority] = useState('');

  function add(s = page === 'Visão geral' ? 'Tarefas' : section, parent = '') {
    if (!canEdit || !board) return;
    F({
      id: crypto.randomUUID(),
      section: s,
      ...(isStaff ? { staffKind: 'Técnico' } : {}),
      ...(s === 'Competição' ? { matchKind: parent ? 'Checklist' : 'Torneio', tournament: parent } : {}),
      ...(s === 'Tarefas' && priority ? { priority } : {}),
      title: '',
      area: s === 'Competição' ? 'Gestão' : areas[0],
      status: options[s][0],
      owner: '',
      date: day(),
      start: '',
      end: '',
      week: board!.week,
      block: '',
      note: '',
    });
    E('');
  }
  async function save(data: Board): Promise<boolean> {
    if (!canEdit || saving.current) return false;
    const invalid = linkError(data.items);
    if (invalid) {
      E(invalid);
      return false;
    }
    saving.current = true;
    S(true);
    E('');
    try {
      const j = await saveBoard(data, revision);
      latestRevision.current = j.revision;
      B(data);
      R(j.revision);
      F(null);
      G(false);
      C(false);
      return true;
    } catch (e) {
      if (e instanceof BoardError && e.status === 409) {
        C(true);
        await refresh();
        E(
          'Outra pessoa alterou o painel. Seu rascunho foi preservado. Compare com a versão atual antes de salvar novamente.',
        );
      } else E(errorMessage(e));
      return false;
    } finally {
      S(false);
      saving.current = false;
    }
  }

  const tasks = board?.items.filter((i) => i.section === 'Tarefas' && i.week === board.week) || [],
    done = tasks.filter((i) => i.status === 'Concluído').length,
    bookings = (board?.items || [])
      .filter((i) => i.section === 'Agenda do robô' && i.date >= day())
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
    pct = tasks.length ? Math.round((done * 100) / tasks.length) : 0;
  const badge = (i: Item) => (
    <span className={'badge b' + (i.block ? 5 : Math.max(0, stages.indexOf(i.status)))}>
      {i.block ? 'Bloqueado' : i.status}
    </span>
  );
  const formField = (label: string, k: keyof Item, type = 'text', required = false) => (
    <label>
      {label}
      <input
        type={type}
        required={required}
        value={edit![k] || ''}
        max={k === 'begin' ? edit!.date : undefined}
        min={k === 'date' && edit!.section === 'Tarefas' ? edit!.begin : undefined}
        onChange={(e) => F({ ...edit!, [k]: e.target.value })}
      />
    </label>
  );
  const title: Record<string, string> = {
    Tarefas: 'Nova tarefa',
    'Agenda do robô': 'Nova reserva',
    Testes: 'Novo teste',
    Pessoas: 'Adicionar pessoa',
    Compras: 'Nova compra',
    Competição: 'Novo torneio',
    Técnicos: 'Adicionar técnico',
    Falhas: 'Registrar falha',
    Subsistemas: 'Novo subsistema',
    Habilidades: 'Registrar habilidade',
    Inventário: 'Cadastrar componente',
    Documentação: 'Novo documento',
  };
  const list = (board?.items || [])
    .filter(
      (i) =>
        i.section === section &&
        (section !== 'Pessoas' || (i.staffKind === 'Técnico') === isStaff) &&
        (!priority || i.priority === priority) &&
        (step === 'Todas' || i.status === step) &&
        (filter === 'Todas' || i.area === filter) &&
        [i.title, i.owner, i.cause, i.fix, i.note, i.location]
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) =>
      page === 'Agenda do robô'
        ? (a.date + a.start).localeCompare(b.date + b.start)
        : page === 'Falhas'
          ? Number(a.status === 'Resolvida') - Number(b.status === 'Resolvida') || gut(b) - gut(a)
          : 0,
    );
  return (
    <div className="shell">
      <aside className={menu ? 'open' : ''}>
        <div className="brand">
          <img src="/sharks-9199.png" alt="Escudo da Sharks #9199" />
          <div>
            SOS <small>SHARKS · ROBOTEAM #9199</small>
          </div>
        </div>
        {Object.entries({
          Operações: ['Visão geral', 'Tarefas', 'Agenda do robô', 'Testes'],
          Planejamento: [gantt, matrix, 'MoSCoW', 'Eisenhower'],
          Engenharia: ['Subsistemas', 'Falhas', 'Compras', 'Inventário', 'Documentação'],
          RoboTeam: ['Pessoas', 'Técnicos', 'Habilidades'],
          Arena: ['Competição', 'Histórico FRC'],
        }).map(([group, entries]) => (
          <div key={group} className="navGroup">
            <small className="group">{group}</small>
            {entries.map((p) => {
              const I =
                p === 'Eisenhower'
                  ? Table2
                  : p === 'MoSCoW'
                    ? ListOrdered
                    : p === 'Técnicos'
                      ? Contact
                      : p === gantt
                        ? ChartGantt
                        : p === matrix
                          ? Table2
                          : p === 'Histórico FRC'
                            ? Flag
                            : icons[pages.indexOf(p)];
              return (
                <button
                  key={p}
                  aria-current={p === page ? 'page' : undefined}
                  className={'nav ' + (p === page ? 'sel' : '')}
                  onClick={() => nav(p)}
                >
                  <I />
                  {p === 'Competição' ? 'Torneios' : p}
                </button>
              );
            })}
          </div>
        ))}
        <div className="base">
          <MapPin size={16} /> Taubaté, SP
        </div>
      </aside>
      {menu && <button aria-label="Fechar menu" className="shade" onClick={() => M(false)} />}
      <main>
        <header>
          <button className="mobile" onClick={() => M(true)} aria-label="Menu">
            <Menu />
          </button>
          <span>Sharks #9199</span>
          <ChevronRight size={14} />
          <b>{displayPage}</b>
          <span className="season">
            <i /> Temporada {day().slice(0, 4)}
          </span>
        </header>
        <article>
          <div className="heading">
            <div>
              <div className="eyebrow">
                {page === 'Visão geral' ? 'CENTRAL DO ROBOTEAM' : 'SHARKS ORGANIZATION SYSTEM'}
              </div>
              <h1>{page === 'Visão geral' ? 'Sharks Organization System' : displayPage}</h1>
            </div>
            {page !== 'Histórico FRC' && (
              <button className="primary" disabled={!board || !canEdit} onClick={() => add()}>
                <Plus />
                {title[page] || 'Nova tarefa'}
              </button>
            )}
          </div>
          {err && !edit && !goal && (
            <p role="alert">
              {err}{' '}
              <button
                onClick={() => {
                  E('');
                  refresh();
                }}
              >
                Atualizar
              </button>
            </p>
          )}
          {page === 'Histórico FRC' ? (
            <Scouting />
          ) : !board ? (
            <p>{err ? 'Não foi possível carregar o painel.' : 'Carregando SOS…'}</p>
          ) : page === 'Visão geral' ? (
            <>
              <section className="hero">
                <div className="teamRobot">
                  <img src="/robo-9199.webp" alt="Robô da Sharks 9199 com bumper azul na arena" />
                  <a
                    href="https://noticias.portaldaindustria.com.br/noticias/robotica/sao-paulo-recebe-torneio-internacional-de-robotica-com-equipes-do-brasil-e-da-argentina/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Foto · Agência de Notícias da Indústria
                  </a>
                </div>
                <div className="heroContent">
                  <div className="heroLabel">
                    <Target size={16} /> META DA SEMANA{' '}
                    <button
                      aria-label="Editar meta da semana"
                      disabled={!canEdit}
                      onClick={() => {
                        GT(board.goal);
                        W(board.week);
                        formRevision.current = revision;
                        G(true);
                        C(false);
                        E('');
                      }}
                    >
                      <Pencil size={15} />
                    </button>
                  </div>
                  <h2>{board.goal}</h2>
                  <div className="progress">
                    <i style={{ width: pct + '%' }} />
                  </div>
                  <small>
                    {done} de {tasks.length} tarefas concluídas · Semana de {short(board.week)}
                  </small>
                </div>
              </section>
              <div className="metrics">
                {[
                  [PanelsTopLeft, 'Tarefas da semana', tasks.length, 'Tarefas'],
                  [
                    Activity,
                    'Em execução',
                    tasks.filter((i) => i.status === 'Em execução').length,
                    'Tarefas',
                  ],
                  [Clock3, 'Reservas a partir de hoje', bookings.length, 'Agenda do robô'],
                  [
                    CheckCheck,
                    'Testes registrados',
                    board.items.filter((i) => i.section === 'Testes').length,
                    'Testes',
                  ],
                ].map(([Icon, label, value, target], idx) => {
                  const I = Icon as typeof Target;
                  return (
                    <button key={idx} onClick={() => nav(String(target))}>
                      <div className={'metricIcon m' + idx}>
                        <I size={19} />
                      </div>
                      <strong>{String(value)}</strong>
                      <span>{String(label)}</span>
                    </button>
                  );
                })}
              </div>
              <RobotOverview board={board} onEdit={F} />
              <section className="panel teamOrg" aria-labelledby="team-org-heading">
                <h2 id="team-org-heading">Organização do RoboTeam · 2026</h2>
                <dl>
                  <div>
                    <dt>Responsáveis pela organização</dt>
                    <dd>Giovana e Maria Fernanda</dd>
                  </div>
                  <div>
                    <dt>Aprendizes de organização</dt>
                    <dd>Guilherme Tomboly e Mariana</dd>
                  </div>
                </dl>
              </section>
              <div className="panels">
                <section className="panel">
                  <div className="panelHead">
                    <h3>Tarefas da semana</h3>
                    <button onClick={() => nav('Tarefas')}>
                      Ver quadro <ChevronRight />
                    </button>
                  </div>
                  {tasks.slice(0, 5).map((i) => (
                    <button key={i.id} className="row" onClick={() => F(i)}>
                      <span className={'marker a' + areas.indexOf(i.area)}></span>
                      <span className="details">
                        <b>{i.title}</b>
                        <small>
                          {i.area}
                          {i.owner ? ' · ' + i.owner : ''}
                        </small>
                      </span>
                      {badge(i)}
                    </button>
                  ))}
                  {!tasks.length && <p>Nenhuma tarefa nesta semana.</p>}
                </section>
                <section className="panel">
                  <div className="panelHead">
                    <h3>Agenda do robô</h3>
                    <button onClick={() => nav('Agenda do robô')} aria-label="Ver toda a agenda">
                      <ChevronRight />
                    </button>
                  </div>
                  {bookings.slice(0, 3).map((i) => (
                    <button key={i.id} className="row booking" onClick={() => F(i)}>
                      <span className="date">
                        {i.date.slice(-2)}
                        <small>{fmt(i.date, { month: 'short' }).replace('.', '')}</small>
                      </span>
                      <span className="details">
                        <b>{i.title}</b>
                        <small>
                          {i.start} – {i.end} · {i.area}
                        </small>
                      </span>
                    </button>
                  ))}
                  {!bookings.length && <p>Nenhum horário reservado.</p>}
                  <button className="reserve" disabled={!canEdit} onClick={() => add('Agenda do robô')}>
                    <Plus size={16} /> Reservar horário
                  </button>
                </section>
              </div>
            </>
          ) : (
            <>
              <div className="tools">
                <label>
                  <Search size={17} />
                  <input
                    placeholder={
                      page === 'Falhas'
                        ? 'Buscar sintoma, causa ou correção'
                        : 'Buscar por título ou responsável'
                    }
                    value={query}
                    onChange={(e) => Q(e.target.value)}
                  />
                </label>
                {!tournament && (
                  <label>
                    <SlidersHorizontal size={16} />
                    <select aria-label="Filtrar área" value={filter} onChange={(e) => A(e.target.value)}>
                      {['Todas', ...areas].map((a) => (
                        <option key={a}>{a}</option>
                      ))}
                    </select>
                  </label>
                )}
                {section === 'Tarefas' && (
                  <label>
                    <select
                      aria-label="Prioridade MoSCoW"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                    >
                      <option value="">Todas as prioridades</option>
                      {priorities.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                )}
                {section !== 'Pessoas' && !tournament && (options[page] || (planning && stages)) && (
                  <label>
                    <select
                      aria-label="Filtrar por etapa"
                      value={step}
                      onChange={(e) => Step(e.target.value)}
                    >
                      <option value="Todas">Todas as etapas</option>
                      {(options[page] || stages).map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {page === 'Eisenhower' ? (
                <Eisenhower items={list} edit={F} />
              ) : page === 'MoSCoW' ? (
                <Moscow items={list} edit={F} />
              ) : page === 'Subsistemas' ? (
                <Readiness items={list} all={board.items} edit={F} />
              ) : page === 'Habilidades' ? (
                <Skills items={list} all={board.items} edit={F} />
              ) : page === 'Competição' ? (
                <Tournaments items={list} all={board.items} edit={F} add={(id) => add('Competição', id)} />
              ) : page === gantt ? (
                <Gantt all={board.items} items={list} week={board.week} onEdit={F} />
              ) : page === matrix ? (
                <Matrix items={list} onEdit={F} />
              ) : page === 'Tarefas' ? (
                <div className="kanban">
                  {stages.map((s) => (
                    <section key={s}>
                      <h4>
                        {s} <small>{list.filter((i) => i.status === s).length}</small>
                      </h4>
                      {list
                        .filter((i) => i.status === s)
                        .map((i) => (
                          <button className="card" onClick={() => F(i)} key={i.id}>
                            <small>{i.area}</small>
                            <b>{i.title}</b>
                            {i.priority && <small className="priorityText">{i.priority}</small>}
                            {i.block && <em>Bloqueado · {i.block}</em>}
                            <small>
                              {i.owner || 'Sem responsável'} · {short(i.date)}
                            </small>
                          </button>
                        ))}
                    </section>
                  ))}
                </div>
              ) : (
                <section className="panel">
                  {list.map((i) => (
                    <button className="row" onClick={() => F(i)} key={i.id}>
                      <div className="details">
                        <b>{i.title}</b>
                        <small>
                          {i.area} · {short(i.date)} {i.start && ' · ' + i.start + ' – ' + i.end}{' '}
                          {i.owner && ' · ' + i.owner}
                          {i.section === 'Compras' &&
                            i.cost &&
                            ' · ' +
                              Number(i.cost).toLocaleString('pt-BR', {
                                style: 'currency',
                                currency: 'BRL',
                              })}
                          {i.section === 'Falhas' && ` · GUT ${gut(i) || '—'} / FMEA ${fmea(i) || '—'}`}
                          {i.section === 'Inventário' &&
                            ` · ${i.quantity || '0'} un. · ${i.location || 'Local não informado'}`}
                        </small>
                      </div>
                      {i.section !== 'Pessoas' && badge(i)}
                    </button>
                  ))}
                  {!list.length && (
                    <div className="empty">
                      <BookOpen />
                      <h3>{query || filter !== 'Todas' ? 'Nenhum resultado' : 'Nenhum registro ainda'}</h3>
                      <button disabled={!canEdit} onClick={() => add()}>
                        {title[page]}
                      </button>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </article>
      </main>
      {board && canEdit && (
        <Assistant board={board} revision={revision} disabled={busy || !!edit || goal} save={save} />
      )}
      <dialog
        ref={dialog}
        onCancel={() => {
          if (!busy) {
            F(null);
            G(false);
          }
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!board || !canEdit || busy) return;
            if (formRevision.current !== revision && !conflict) {
              C(true);
              E('O painel mudou durante a edição. Compare a versão atual e confirme novamente.');
              return;
            }
            if (
              edit?.section === 'Tarefas' &&
              edit.status === 'Concluído' &&
              (edit.block ||
                taskLinks(edit).some((id) => board.items.find((i) => i.id === id)?.status !== 'Concluído'))
            ) {
              E('Remova os impedimentos e conclua as dependências primeiro.');
              return;
            }
            if (
              conflict &&
              !confirm(
                'O painel foi alterado. Confirmar a substituição dos campos deste registro ou meta pela sua versão?',
              )
            )
              return;
            if (goal) save({ ...board, goal: goalText.trim(), week: monday(week) });
            else if (edit)
              save({
                ...board,
                items: [
                  ...board.items.filter((i) => i.id !== edit.id),
                  { ...edit, title: edit.title.trim(), week: monday(edit.week) },
                ],
              });
          }}
        >
          <div className="panelHead">
            <h3>
              {goal
                ? 'Meta da semana'
                : edit
                  ? board?.items.some((i) => i.id === edit.id)
                    ? 'Editar registro'
                    : edit.staffKind === 'Técnico'
                      ? 'Adicionar técnico'
                      : edit.matchKind === 'Checklist'
                        ? 'Novo item de checklist'
                        : title[edit.section]
                  : ''}
            </h3>
            <button
              type="button"
              aria-label="Fechar"
              disabled={busy}
              onClick={() => {
                G(false);
                F(null);
                C(false);
              }}
            >
              <X />
            </button>
          </div>
          {goal ? (
            <>
              <label>
                Meta
                <input required value={goalText} onChange={(e) => GT(e.target.value)} />
              </label>
              <label>
                Semana de referência
                <input required type="date" value={week} onChange={(e) => W(e.target.value)} />
              </label>
            </>
          ) : (
            edit && (
              <>
                {edit.section === 'Pessoas' && (
                  <label>
                    Cadastro
                    <select
                      value={edit.staffKind || 'Integrante'}
                      onChange={(e) => F({ ...edit, staffKind: e.target.value })}
                    >
                      <option>Integrante</option>
                      <option>Técnico</option>
                    </select>
                  </label>
                )}
                {formField(
                  edit.section === 'Pessoas'
                    ? 'Nome'
                    : edit.matchKind === 'Torneio'
                      ? 'Nome do torneio'
                      : edit.section === 'Falhas'
                        ? 'Sintoma observado'
                        : edit.section === 'Habilidades'
                          ? 'Habilidade'
                          : 'Título',
                  'title',
                  'text',
                  true,
                )}
                <div className="pair">
                  {(['area', 'status'] as const)
                    .filter(
                      (k) =>
                        !(edit.section === 'Pessoas' && k === 'status') &&
                        !(edit.section === 'Competição' && k === 'area'),
                    )
                    .map((k) => (
                      <label key={k}>
                        {k === 'area' ? 'Área' : 'Etapa'}
                        <select value={edit[k]} onChange={(e) => F({ ...edit, [k]: e.target.value })}>
                          {(k === 'area' ? areas : options[edit.section]).map((s) => (
                            <option value={s} key={s}>
                              {edit.matchKind === 'Torneio'
                                ? s === 'Verificado'
                                  ? 'Encerrado'
                                  : 'Em preparação'
                                : s}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                </div>
                <div className="pair">
                  {edit.section === 'Pessoas'
                    ? formField('Função na equipe', 'owner')
                    : formField('Responsável', 'owner')}
                  {formField(
                    edit.section === 'Tarefas'
                      ? 'Prazo'
                      : edit.matchKind === 'Torneio'
                        ? 'Início'
                        : edit.section === 'Pessoas'
                          ? 'Entrada na equipe'
                          : 'Data',
                    'date',
                    'date',
                    true,
                  )}
                </div>{' '}
                {['Testes', 'Falhas'].includes(edit.section) && (
                  <label>
                    Subsistema
                    <select
                      value={edit.unit || ''}
                      onChange={(e) => {
                        const unit = board?.items.find((i) => i.id === e.target.value);
                        F({ ...edit, unit: unit?.id || '', version: unit?.version || '' });
                      }}
                    >
                      <option value="">Sem vínculo</option>
                      {board?.items
                        .filter((i) => i.section === 'Subsistemas')
                        .map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.title}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {['Subsistemas', 'Testes'].includes(edit.section) &&
                  formField(
                    'Versão ou configuração',
                    'version',
                    'text',
                    edit.section === 'Subsistemas' || !!edit.unit,
                  )}
                {edit.section === 'Testes' && (
                  <label>
                    Ambiente
                    <select
                      required={!!edit.unit}
                      value={edit.environment || ''}
                      onChange={(e) => F({ ...edit, environment: e.target.value })}
                    >
                      <option value="">Selecionar</option>
                      {['Robô real', 'Simulação', 'Bancada'].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                )}
                {edit.section === 'Falhas' && (
                  <>
                    {formField('Causa identificada', 'cause')}
                    {formField('Correção e verificação', 'fix', 'text', edit.status === 'Resolvida')}
                    <details className="planFields">
                      <summary>
                        Priorização GUT ({gut(edit) || 'não avaliado'}) / FMEA (
                        {fmea(edit) || 'não avaliado'})
                      </summary>
                      <p>
                        Escala 1–5. Gravidade: impacto; urgência: prazo; tendência: piora; ocorrência:
                        frequência; detecção: 5 = difícil detectar. Não substitui a avaliação de segurança.
                      </p>
                      {(
                        [
                          ['gravity', 'Gravidade'],
                          ['urgency', 'Urgência'],
                          ['trend', 'Tendência'],
                          ['occurrence', 'Ocorrência'],
                          ['detection', 'Dificuldade de detecção'],
                        ] as const
                      ).map(([k, label]) => (
                        <label key={k}>
                          {label}
                          <select
                            value={edit[k] || ''}
                            onChange={(e) => F({ ...edit, [k]: e.target.value })}
                          >
                            <option value="">Não avaliado</option>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <option key={n}>{n}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </details>
                  </>
                )}
                {edit.section === 'Inventário' && (
                  <>
                    {formField('Localização', 'location')}
                    <div className="pair">
                      {(['quantity', 'minimum'] as const).map((k) => (
                        <label key={k}>
                          {k === 'quantity' ? 'Quantidade' : 'Estoque mínimo'}
                          <input
                            type="number"
                            min="0"
                            step="1"
                            required={k === 'quantity'}
                            value={edit[k] || ''}
                            onChange={(e) => F({ ...edit, [k]: e.target.value })}
                          />
                        </label>
                      ))}
                    </div>
                  </>
                )}
                {edit.section === 'Documentação' && (
                  <>
                    {formField('Versão', 'version')}
                    {formField('Link do documento', 'evidence', 'url')}
                  </>
                )}
                {['Testes', 'Falhas'].includes(edit.section) &&
                  formField('Link do log ou evidência', 'evidence', 'url')}
                {edit.section === 'Compras' && (
                  <label>
                    Custo previsto (R$)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={edit.cost || ''}
                      onChange={(e) => F({ ...edit, cost: e.target.value })}
                    />
                  </label>
                )}
                {edit.section === 'Habilidades' && (
                  <label>
                    Integrante
                    <select
                      required
                      value={edit.person || ''}
                      onChange={(e) => F({ ...edit, person: e.target.value })}
                    >
                      <option value="">Selecione em Pessoas</option>
                      {board?.items
                        .filter((i) => i.section === 'Pessoas')
                        .map((i) => (
                          <option value={i.id} key={i.id}>
                            {i.title}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {edit.section === 'Competição' &&
                  (edit.matchKind === 'Torneio' ? (
                    <>
                      <label>
                        Fim
                        <input
                          type="date"
                          min={edit.date}
                          value={edit.until || ''}
                          onChange={(e) => F({ ...edit, until: e.target.value })}
                        />
                      </label>
                      {formField('Local do torneio', 'location')}
                    </>
                  ) : (
                    <label>
                      Torneio
                      <select
                        value={edit.tournament || ''}
                        onChange={(e) => F({ ...edit, tournament: e.target.value })}
                      >
                        <option value="">Histórico sem torneio</option>
                        {board?.items
                          .filter((i) => i.matchKind === 'Torneio')
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.title}
                            </option>
                          ))}
                      </select>
                    </label>
                  ))}
                {edit.section === 'Tarefas' && (
                  <>
                    <label>
                      Matriz de Eisenhower
                      <select
                        value={edit.quadrant || ''}
                        onChange={(e) => F({ ...edit, quadrant: e.target.value })}
                      >
                        <option value="">A classificar</option>
                        {quadrants.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Prioridade MoSCoW
                      <select
                        value={edit.priority || ''}
                        onChange={(e) => F({ ...edit, priority: e.target.value })}
                      >
                        <option value="">A classificar</option>
                        {priorities.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <div className="pair">
                      {formField('Início planejado', 'begin', 'date')}
                      {formField('Semana da meta', 'week', 'date', true)}
                    </div>
                    {formField('Impedimento', 'block')}
                    <details className="planFields">
                      <summary>Depende de outras tarefas ({taskLinks(edit).length})</summary>
                      {board?.items
                        .filter((i) => i.section === 'Tarefas' && i.id !== edit.id)
                        .map((i) => (
                          <label className="dependency" key={i.id}>
                            <input
                              type="checkbox"
                              checked={taskLinks(edit).includes(i.id)}
                              onChange={(e) =>
                                F({
                                  ...edit,
                                  predecessors: (e.target.checked
                                    ? [...taskLinks(edit), i.id]
                                    : taskLinks(edit).filter((id) => id !== i.id)
                                  ).join('|'),
                                })
                              }
                            />
                            {i.title}
                          </label>
                        ))}
                    </details>
                    <details className="planFields" open={page === matrix || undefined}>
                      <summary>Planejamento 5W2H</summary>
                      <p>O título, o responsável e as datas já compõem a matriz.</p>
                      {formField('Por que fazer?', 'why')}
                      {formField('Onde será feito?', 'place')}
                      {formField('Como será feito?', 'method')}
                      <label>
                        Custo previsto (R$)
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={edit.cost || ''}
                          onChange={(e) => F({ ...edit, cost: e.target.value })}
                        />
                      </label>
                    </details>
                  </>
                )}
                {edit.section === 'Agenda do robô' && (
                  <div className="pair">
                    {formField('Início', 'start', 'time', true)}
                    {formField('Fim', 'end', 'time', true)}
                  </div>
                )}
                <label>
                  {edit.section === 'Testes'
                    ? 'Procedimento, resultado e evidência'
                    : edit.section === 'Pessoas'
                      ? 'Observações'
                      : 'Detalhes e critério de conclusão'}
                  <textarea
                    rows={3}
                    value={edit.note}
                    onChange={(e) => F({ ...edit, note: e.target.value })}
                  />
                </label>
              </>
            )
          )}
          {conflict && (
            <div className="sos-conflict">
              <b>Versão atual no banco</b>
              <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {goal
                  ? board?.goal
                  : edit
                    ? JSON.stringify(
                        board?.items.find((i) => i.id === edit.id) || 'Registro removido',
                        (key, value) =>
                          key === 'area' && edit.section === 'Competição' ? undefined : value,
                        2,
                      )
                    : ''}
              </p>
            </div>
          )}
          {err && <p role="alert">{err}</p>}
          <footer>
            {isAdmin && edit && board?.items.some((i) => i.id === edit.id) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (confirm('Excluir este registro?'))
                    save({ ...board, items: board.items.filter((i) => i.id !== edit.id) });
                }}
              >
                Excluir
              </button>
            )}
            <button
              className="primary"
              disabled={!canEdit || busy || !!(goal && !goalText.trim())}
              type="submit"
            >
              {busy ? 'Salvando…' : 'Salvar'}
            </button>
          </footer>
        </form>
      </dialog>
    </div>
  );
}
