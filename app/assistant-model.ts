import { areas, options, monday, readiness, taskLinks, type Board, type Item } from './model';
export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
export const examples = [
  'Criar torneio: Regional; local: São Paulo; data: amanhã',
  'Quais tarefas estão atrasadas?',
  'Saúde do robô',
  'Agenda de hoje',
  'Estoque baixo',
  'Documentação',
  'Criar tarefa: Calibrar PID; área: Programação; responsável: Guilherme; prazo: amanhã',
  'Reservar robô: Testar autônomo; área: Programação; data: amanhã; início: 14:00; fim: 15:00',
  'Concluir tarefa: Calibrar PID',
  'Registrar falha: Swerve desalinhado; área: Mecânica',
  'Registrar teste: Teste de trajetória; área: Programação; subsistema: Swerve; resultado: Aprovado; ambiente: Robô real',
  'Solicitar compra: Correia; área: Mecânica; custo: 50',
  'Meta da semana: Validar o autônomo',
];
export type Reply = { text: string; item?: Item; goal?: string };
export const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
function plus(d: string, n: number) {
  const x = new Date(d + 'T12:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
function date(s: string, d: string) {
  const v = normalize(s);
  if (v === 'hoje') return d;
  if (v === 'amanha') return plus(d, 1);
  if (v === 'depois de amanha') return plus(d, 2);
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const val = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : s;
  return /^\d{4}-\d{2}-\d{2}$/.test(val) &&
    !isNaN(Date.parse(val)) &&
    new Date(val).toISOString().slice(0, 10) === val
    ? val
    : '';
}
function unique(items: Item[], s: string) {
  const q = normalize(s);
  if (!q) return [];
  const exact = items.filter((i) => normalize(i.title) === q);
  return exact.length ? exact : items.filter((i) => normalize(i.title).includes(q));
}
const lines = (items: Item[], fn: (i: Item) => string) =>
  items.length
    ? items.slice(0, 25).map(fn).join('\n') + (items.length > 25 ? `\n… e mais ${items.length - 25}.` : '')
    : 'Nenhum registro encontrado.';
export function interpret(
  message: string,
  board: Board,
  d = today(),
  makeId = () => crypto.randomUUID(),
): Reply {
  const text = message.trim(),
    q = normalize(text),
    items = board.items,
    tasks = items.filter((i) => i.section === 'Tarefas');
  const parts = text.split(';').map((s) => s.trim()),
    head = parts.shift() || '',
    sep = head.indexOf(':'),
    verb = normalize(sep < 0 ? head : head.slice(0, sep)),
    title = sep < 0 ? '' : head.slice(sep + 1).trim();
  const fields: Record<string, string> = Object.create(null);
  for (const p of parts) {
    const k = p.indexOf(':');
    if (k > 0) fields[normalize(p.slice(0, k))] = p.slice(k + 1).trim();
  }
  const get = (...names: string[]) => names.map((n) => fields[n]).find(Boolean) || '';
  if (
    [
      'concluir tarefa',
      'iniciar tarefa',
      'atualizar tarefa',
      'atribuir tarefa',
      'verificar checklist',
      'resolver falha',
    ].includes(verb)
  ) {
    const section =
      verb === 'resolver falha' ? 'Falhas' : verb === 'verificar checklist' ? 'Competição' : 'Tarefas';
    const found = unique(
      items.filter(
        (i) =>
          i.section === section &&
          (section !== 'Competição' || (i.matchKind !== 'Partida' && i.matchKind !== 'Torneio')),
      ),
      title,
    );
    if (found.length !== 1)
      return {
        text: found.length
          ? 'Há mais de um resultado. Use o título exato: ' + found.map((i) => i.title).join(', ')
          : 'Não encontrei esse registro. Confira o título.',
      };
    const i = { ...found[0] };
    const status =
      verb === 'concluir tarefa'
        ? 'Concluído'
        : verb === 'iniciar tarefa'
          ? 'Em execução'
          : verb === 'verificar checklist'
            ? 'Verificado'
            : verb === 'resolver falha'
              ? 'Resolvida'
              : get('status', 'etapa');
    if (status) {
      const valid = options[section].find((v) => normalize(v) === normalize(status));
      if (!valid) return { text: 'Etapa inválida. Opções: ' + options[section].join(', ') };
      i.status = valid;
    }
    if (get('responsavel')) i.owner = get('responsavel');
    if (get('prazo', 'data')) {
      const v = date(get('prazo', 'data'), d);
      if (!v) return { text: 'Data inválida. Use AAAA-MM-DD, hoje ou amanhã.' };
      i.date = v;
    }
    if (get('correcao')) i.fix = get('correcao');
    if (get('nota', 'detalhes')) i.note = get('nota', 'detalhes');
    if (
      i.status === 'Concluído' &&
      (i.block || taskLinks(i).some((id) => items.find((x) => x.id === id)?.status !== 'Concluído'))
    )
      return { text: 'A tarefa ainda possui impedimentos ou dependências não concluídas.' };
    if (i.section === 'Falhas' && i.status === 'Resolvida' && !i.fix?.trim())
      return { text: 'Informe a correção e verificação: resolver falha: título; correção: procedimento.' };
    return { text: 'Revise a atualização antes de salvar.', item: i };
  }
  if (verb === 'meta da semana' && title)
    return { text: 'Revise a nova meta antes de salvar.', goal: title };
  const create: Record<string, string> = {
    'criar tarefa': 'Tarefas',
    'nova tarefa': 'Tarefas',
    'reservar robo': 'Agenda do robô',
    'registrar falha': 'Falhas',
    'registrar teste': 'Testes',
    'solicitar compra': 'Compras',
    'criar torneio': 'Competição',
    'criar checklist': 'Competição',
    'cadastrar subsistema': 'Subsistemas',
  };
  if (create[verb]) {
    const section = create[verb];
    if (!title) return { text: 'Informe o título após os dois-pontos.' };
    const area =
      section === 'Competição' ? 'Gestão' : areas.find((a) => normalize(a) === normalize(get('area')));
    if (!area) return { text: 'Informe a área: ' + areas.join(', ') + '.' };
    const when = get('data', 'prazo');
    const dt = when ? date(when, d) : d;
    if (!dt) return { text: 'Data inválida. Use AAAA-MM-DD, hoje ou amanhã.' };
    const i: Item = {
      id: makeId(),
      section,
      title,
      area,
      owner: get('responsavel'),
      status: options[section][0],
      date: dt,
      week: monday(dt),
      start: '',
      end: '',
      note: get('detalhes', 'nota'),
      block: '',
    };
    if (section === 'Agenda do robô') {
      i.start = get('inicio');
      i.end = get('fim');
      if (
        !when ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(i.start) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(i.end) ||
        i.start >= i.end ||
        dt < d
      )
        return { text: 'Informe data futura ou de hoje, início e fim válidos (HH:MM).' };
      if (items.some((x) => x.section === section && x.date === dt && x.start < i.end && i.start < x.end))
        return { text: 'O robô já está reservado nesse intervalo.' };
    }
    if (section === 'Testes' || section === 'Falhas') {
      const unit = get('subsistema');
      if (unit) {
        const found = unique(
          items.filter((x) => x.section === 'Subsistemas'),
          unit,
        );
        if (found.length !== 1) return { text: 'Subsistema não encontrado ou ambíguo.' };
        i.unit = found[0].id;
        i.version = get('versao') || found[0].version || '';
      }
      if (section === 'Testes') {
        const result = get('resultado', 'status');
        if (result) {
          const status = options.Testes.find((x) => normalize(x) === normalize(result));
          if (!status) return { text: 'Resultado inválido: Planejado, Aprovado ou Reprovado.' };
          i.status = status;
        }
        const env = get('ambiente');
        i.environment =
          ['Robô real', 'Simulação', 'Bancada'].find((x) => normalize(x) === normalize(env)) || '';
        if ((i.unit || i.status !== 'Planejado') && (!i.environment || (!i.version && i.unit)))
          return { text: 'Informe ambiente e versão do subsistema (se vinculado).' };
      }
    }
    if (section === 'Subsistemas') {
      i.version = get('versao');
      if (!i.version) return { text: 'Informe a versão do subsistema.' };
    }
    if (section === 'Compras') {
      i.cost = get('custo').replace(',', '.');
      if (i.cost && !/^\d+(\.\d{1,2})?$/.test(i.cost)) return { text: 'Custo inválido. Exemplo: 50,00.' };
    }
    if (section === 'Competição') {
      i.matchKind = verb === 'criar torneio' ? 'Torneio' : 'Checklist';
      if (i.matchKind === 'Checklist') {
        const tournaments = unique(
          items.filter((t) => t.matchKind === 'Torneio'),
          get('torneio'),
        );
        if (tournaments.length !== 1) return { text: 'Informe um único torneio com o campo torneio.' };
        i.tournament = tournaments[0].id;
      } else {
        i.location = get('local');
      }
    }
    return { text: 'Revise o novo registro antes de salvar.', item: i };
  }
  if (/saude|prontidao|status do robo|robot health/.test(q))
    return {
      text: lines(
        items.filter((i) => i.section === 'Subsistemas'),
        (i) => `${i.title}: ${readiness(i, items).status}`,
      ),
    };
  if (/atrasad/.test(q))
    return {
      text: lines(
        tasks.filter((i) => i.status !== 'Concluído' && i.date < d),
        (i) => `${i.title} — ${i.owner || i.area} — prazo ${i.date}`,
      ),
    };
  if (/bloquead|impedimento/.test(q))
    return {
      text: lines(
        tasks.filter(
          (i) =>
            i.status !== 'Concluído' &&
            (i.block || taskLinks(i).some((id) => items.find((x) => x.id === id)?.status !== 'Concluído')),
        ),
        (i) => `${i.title} — ${i.block || 'Dependência pendente'}`,
      ),
    };
  if (/agenda|reservas|horario/.test(q))
    return {
      text: lines(
        items
          .filter(
            (i) =>
              i.section === 'Agenda do robô' &&
              (q.includes('hoje')
                ? i.date === d
                : q.includes('amanha')
                  ? i.date === plus(d, 1)
                  : i.date >= d),
          )
          .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
        (i) => `${i.date} ${i.start}–${i.end} — ${i.title}`,
      ),
    };
  if (/inventario|estoque/.test(q))
    return {
      text: lines(
        items.filter(
          (i) =>
            i.section === 'Inventário' &&
            (!q.includes('baixo') || (!!i.minimum && Number(i.quantity) <= Number(i.minimum))),
        ),
        (i) => `${i.title} — ${i.quantity || '0'} un. — ${i.location || 'Local não informado'}`,
      ),
    };
  if (/documentacao|documentos/.test(q))
    return {
      text: lines(
        items.filter((i) => i.section === 'Documentação'),
        (i) => `${i.title} — ${i.status}${i.evidence ? ' — ' + i.evidence : ''}`,
      ),
    };
  if (/falhas|problemas/.test(q))
    return {
      text: lines(
        items.filter((i) => i.section === 'Falhas' && i.status !== 'Resolvida'),
        (i) => `${i.title} — ${i.status}`,
      ),
    };
  if (/resumo|progresso|situacao|relatorio/.test(q)) {
    const week = tasks.filter((i) => i.week === board.week);
    return {
      text: `Meta: ${board.goal}\nSemana: ${week.filter((i) => i.status === 'Concluído').length}/${week.length} tarefas concluídas.\n${tasks.filter((i) => i.date < d && i.status !== 'Concluído').length} atrasadas; ${items.filter((i) => i.section === 'Falhas' && i.status !== 'Resolvida').length} falhas abertas.\n${items.filter((i) => i.section === 'Subsistemas' && readiness(i, items).status === 'Validado no robô').length}/${items.filter((i) => i.section === 'Subsistemas').length} subsistemas validados.`,
    };
  }
  if (/tarefas/.test(q)) {
    const who = title || text.match(/tarefas (?:de|do|da) (.+)/i)?.[1] || '';
    return {
      text: lines(
        tasks.filter(
          (i) =>
            i.status !== 'Concluído' &&
            (!who || normalize(i.owner).includes(normalize(who)) || normalize(i.area) === normalize(who)) &&
            (!q.includes('hoje') || i.date === d),
        ),
        (i) => `${i.title} — ${i.status} — ${i.owner || i.area} — ${i.date}`,
      ),
    };
  }
  return {
    text: 'Posso consultar tarefas, agenda, falhas e saúde do robô, ou criar e atualizar registros. Use um dos exemplos abaixo. Para frases livres, ative a integração opcional com IA.',
  };
}
