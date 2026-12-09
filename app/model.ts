
export const sections = [
  'Tarefas',
  'Agenda do robô',
  'Testes',
  'Pessoas',
  'Compras',
  'Competição',
  'Subsistemas',
  'Falhas',
  'Inventário',
  'Documentação',
];

export const areas = ['Programação', 'CAD', 'Mecânica'];

export const stages = [
  'Planejado',
  'Pronto',
  'Em execução',
  'Em validação',
  'Concluído',
];

export const options: Record<string, string[]> = {
  Tarefas: stages,
  'Agenda do robô': ['Reservado'],
  Testes: ['Planejado', 'Aprovado', 'Reprovado'],
  Pessoas: ['Ativo', 'Inativo'],
  Compras: ['Solicitado', 'Em compra', 'Recebido'],
  Competição: ['Pendente', 'Verificado'],
  Subsistemas: ['Ativo'],
  Falhas: ['Aberta', 'Em correção', 'Aguardando teste', 'Resolvida'],
  Inventário: ['Disponível', 'Em uso', 'Manutenção', 'Indisponível'],
  Documentação: ['Rascunho', 'Em revisão', 'Publicado'],
};

export const priorities = [
  'Must · Essencial',
  'Should · Importante',
  'Could · Opcional',
  'Won’t · Fora deste ciclo',
];

export const quadrants = [
  'Fazer agora',
  'Agendar',
  'Delegar',
  'Reavaliar',
];

export type Item = {
  id: string;
  section: string;
  title: string;
  area: string;
  owner: string;
  ownerId?: string;
  cadUrl?: string;
  status: string;
  date: string;
  start: string;
  end: string;
  note: string;
  block: string;
  week: string;

  begin?: string;
  why?: string;
  place?: string;
  method?: string;
  cost?: string;
  unit?: string;
  version?: string;
  environment?: string;
  evidence?: string;
  predecessors?: string;
  person?: string;
  cause?: string;
  fix?: string;
  matchKind?: string;
  matchTime?: string;
  gravity?: string;
  urgency?: string;
  trend?: string;
  occurrence?: string;
  detection?: string;
  quantity?: string;
  location?: string;
  minimum?: string;
  stockTarget?: string;
  weeklyUse?: string;
  leadDays?: string;
  reserved?: string;
  packSize?: string;
  unitPrice?: string;
  stockId?: string;
  stockReceipt?: string;
  personKind?: string;
  code?: string;
  category?: string;
  manufacturer?: string;
  supplier?: string;
  legacyArea?: string;

  quadrant?: string;
  staffKind?: string;
  priority?: string;
  tournament?: string;
  until?: string;
};

export type Board = {
  goal: string;
  week: string;
  items: Item[];
};

export function monday(day: string) {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}

export function seed(): Board {
  const day = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date());

  const week = monday(day);

  const row = (
    id: string,
    section: string,
    title: string,
    area: string,
    status: string,
    extra: Partial<Item> = {},
  ): Item => ({
    id,
    section,
    title,
    area,
    status,
    date: day,
    week,
    owner: '',
    note: '',
    block: '',
    start: '',
    end: '',
    ...extra,
  });

  return {
    week,
    goal: 'Validar o rastreamento de peças em movimento',
    items: [
      row(
        't1',
        'Tarefas',
        'Ajustar o tracking de gamepiece',
        'Programação',
        'Em execução',
        {
          note: 'Soltar o RB e verificar a retomada do joystick em cinco tentativas.',
        },
      ),
      row(
        't2',
        'Tarefas',
        'Revisar o suporte da câmera',
        'Mecânica',
        'Em validação',
      ),
      row(
        't3',
        'Tarefas',
        'Organizar o chicote do swerve',
        '',
        'Pronto',
      ),
      row(
        't4',
        'Tarefas',
        'Preparar percurso de teste',
        '',
        'Concluído',
      ),
      row(
        'r1',
        'Agenda do robô',
        'Calibração da câmera',
        'Programação',
        'Reservado',
        {
          start: '14:00',
          end: '14:45',
        },
      ),
      row(
        'r2',
        'Agenda do robô',
        'Treino de aproximação',
        '',
        'Reservado',
        {
          start: '15:00',
          end: '16:00',
        },
      ),
    ],
  };
}

export const taskLinks = (item: Item) =>
  (item.predecessors || '').split('|').filter(Boolean);

export function readiness(unit: Item, items: Item[]) {
  const tests = items
    .filter(
      (i) =>
        i.section === 'Testes' &&
        i.unit === unit.id &&
        i.status !== 'Planejado',
    )
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date));

  const real = tests.find(
    (t) =>
      t.version === unit.version &&
      t.environment === 'Robô real',
  );

  const failure = tests.find(
    (t) =>
      t.version === unit.version &&
      t.status === 'Reprovado' &&
      (!real || t.date >= real.date),
  );

  const test = failure || real;

  const fault = items.find(
    (i) =>
      i.section === 'Falhas' &&
      i.unit === unit.id &&
      i.status !== 'Resolvida',
  );

  const status = fault
    ? 'Falha aberta'
    : !unit.version
      ? 'Configuração pendente'
      : test?.status === 'Aprovado' &&
          test.environment === 'Robô real'
        ? 'Validado no robô'
        : test
          ? 'Teste reprovado'
          : tests.length
            ? 'Reteste necessário'
            : 'Aguardando teste';

  return {
    test: test || tests[0],
    status,
  };
}

export function linkError(items: Item[]): string | undefined {
  const lookup = new Map(items.map((i) => [i.id, i]));

  const finished = new Set<string>();
  const active = new Set<string>();

  function cycle(i: Item): boolean {
    if (active.has(i.id)) return true;
    if (finished.has(i.id)) return false;

    active.add(i.id);

    for (const id of taskLinks(i)) {
      const parent = lookup.get(id);

      if (parent && cycle(parent)) return true;
    }

    active.delete(i.id);
    finished.add(i.id);

    return false;
  }

  for (const i of items) {
    if (i.section === 'Competição' && i.matchKind === 'Torneio' && i.until && i.until < i.date) {
      return 'A data de término do torneio não pode ser anterior ao início.';
    }
    if (
      i.tournament &&
      lookup.get(i.tournament)?.matchKind !== 'Torneio'
    ) {
      return 'Reatribua os itens do checklist antes de excluir o torneio.';
    }

    if (
      i.unit &&
      lookup.get(i.unit)?.section !== 'Subsistemas'
    ) {
      return 'Este subsistema está vinculado a um registro. Revise o vínculo.';
    }

    if (
      i.person &&
      lookup.get(i.person)?.section !== 'Pessoas'
    ) {
      return 'Revise o vínculo com o integrante.';
    }

    if (
      taskLinks(i).some(
        (id) => lookup.get(id)?.section !== 'Tarefas',
      )
    ) {
      return 'Revise as tarefas predecessoras antes de excluir uma tarefa vinculada.';
    }

    if (i.section === 'Tarefas' && cycle(i)) {
      return 'As dependências formam um ciclo. Revise as predecessoras.';
    }

    if (
      i.evidence &&
      !/^https?:\/\//i.test(i.evidence)
    ) {
      return 'Informe um link de evidência HTTP ou HTTPS.';
    }
  }
}

export const gut = (i: Item) =>
  Number(i.gravity || 0) *
  Number(i.urgency || 0) *
  Number(i.trend || 0);

export const fmea = (i: Item) =>
  Number(i.gravity || 0) *
  Number(i.occurrence || 0) *
  Number(i.detection || 0);

export const hasArea = (
  section: string,
  personKind?: string,
) =>
  !['Subsistemas', 'Competição'].includes(section) &&
  !(section === 'Pessoas' && personKind === 'Técnico');
