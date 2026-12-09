export const sections = [
  'Tarefas',
  'Agenda do robô',
  'Testes',
  'Pessoas',
  'Compras',
  'Competição',
  'Subsistemas',
  'Falhas',
  'Habilidades',
  'Inventário',
  'Documentação',
];
export const areas = ['Programação', 'Mecânica', 'Elétrica', 'CAD', 'Estratégia', 'Gestão'];
export const stages = ['Planejado', 'Pronto', 'Em execução', 'Em validação', 'Concluído'];
export const options: Record<string, string[]> = {
  Tarefas: stages,
  'Agenda do robô': ['Reservado'],
  Testes: ['Planejado', 'Aprovado', 'Reprovado'],
  Pessoas: ['Aprendendo', 'Pratica com apoio', 'Pode ensinar'],
  Compras: ['Solicitado', 'Em compra', 'Recebido'],
  Competição: ['Pendente', 'Verificado'],
  Subsistemas: ['Ativo'],
  Falhas: ['Aberta', 'Em correção', 'Aguardando teste', 'Resolvida'],
  Habilidades: ['Aprendendo', 'Faz sozinho', 'Pode ensinar'],
  Inventário: ['Disponível', 'Em uso', 'Manutenção', 'Indisponível'],
  Documentação: ['Rascunho', 'Em revisão', 'Publicado'],
};
export const priorities = [
  'Must · Essencial',
  'Should · Importante',
  'Could · Opcional',
  'Won’t · Fora deste ciclo',
];
export const quadrants = ['Fazer agora', 'Agendar', 'Delegar', 'Reavaliar'];
export type Item = {
  quadrant?: string;
  staffKind?: string;
  priority?: string;
  tournament?: string;
  until?: string;
  id: string;
  section: string;
  title: string;
  area: string;
  owner: string;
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
};
export type Board = { goal: string; week: string; items: Item[] };
export function monday(day: string) {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function seed(): Board {
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date()),
    week = monday(day);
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
      row('t1', 'Tarefas', 'Ajustar o tracking de gamepiece', 'Programação', 'Em execução', {
        note: 'Soltar o RB e verificar a retomada do joystick em cinco tentativas.',
      }),
      row('t2', 'Tarefas', 'Revisar o suporte da câmera', 'Mecânica', 'Em validação'),
      row('t3', 'Tarefas', 'Organizar o chicote do swerve', 'Elétrica', 'Pronto'),
      row('t4', 'Tarefas', 'Preparar percurso de teste', 'Estratégia', 'Concluído'),
      row('r1', 'Agenda do robô', 'Calibração da câmera', 'Programação', 'Reservado', {
        start: '14:00',
        end: '14:45',
      }),
      row('r2', 'Agenda do robô', 'Treino de aproximação', 'Estratégia', 'Reservado', {
        start: '15:00',
        end: '16:00',
      }),
    ],
  };
}

export const taskLinks = (item: Item) => (item.predecessors || '').split('|').filter(Boolean);
export function readiness(unit: Item, items: Item[]) {
  const tests = items
    .filter((i) => i.section === 'Testes' && i.unit === unit.id && i.status !== 'Planejado')
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date));
  const real = tests.find((t) => t.version === unit.version && t.environment === 'Robô real');
  const failure = tests.find(
    (t) => t.version === unit.version && t.status === 'Reprovado' && (!real || t.date >= real.date),
  );
  const test = failure || real;
  const fault = items.find((i) => i.section === 'Falhas' && i.unit === unit.id && i.status !== 'Resolvida');
  const status = fault
    ? 'Falha aberta'
    : !unit.version
      ? 'Configuração pendente'
      : test?.status === 'Aprovado' && test.environment === 'Robô real'
        ? 'Validado no robô'
        : test
          ? 'Teste reprovado'
          : tests.length
            ? 'Reteste necessário'
            : 'Aguardando teste';
  return { test: test || tests[0], status };
}
export function linkError(items: Item[]): string | undefined {
  const lookup = new Map(items.map((i) => [i.id, i]));
  const finished = new Set<string>(),
    active = new Set<string>();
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
  const skills = new Set<string>();
  for (const i of items) {
    if (i.tournament && lookup.get(i.tournament)?.matchKind !== 'Torneio')
      return 'Reatribua os itens do checklist antes de excluir o torneio.';
    if (i.unit && lookup.get(i.unit)?.section !== 'Subsistemas')
      return 'Este subsistema está vinculado a um registro. Revise o vínculo.';
    if (i.person && lookup.get(i.person)?.section !== 'Pessoas')
      return 'Revise o vínculo com o integrante.';
    if (i.section === 'Habilidades') {
      if (!i.person) return 'Selecione o integrante responsável por esta habilidade.';
      const key = JSON.stringify([i.person, i.title.trim().toLocaleLowerCase('pt-BR')]);
      if (skills.has(key)) return 'Já existe uma avaliação desta habilidade para o integrante.';
      skills.add(key);
    }
    if (taskLinks(i).some((id) => lookup.get(id)?.section !== 'Tarefas'))
      return 'Revise as tarefas predecessoras antes de excluir uma tarefa vinculada.';
    if (i.section === 'Tarefas' && cycle(i))
      return 'As dependências formam um ciclo. Revise as predecessoras.';
    if (i.evidence && !/^https?:\/\//i.test(i.evidence))
      return 'Informe um link de evidência HTTP ou HTTPS.';
  }
}

export const gut = (i: Item) => Number(i.gravity || 0) * Number(i.urgency || 0) * Number(i.trend || 0);
export const fmea = (i: Item) =>
  Number(i.gravity || 0) * Number(i.occurrence || 0) * Number(i.detection || 0);
