import type {RobotPhase,RobotPlan} from './robot-roadmap';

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

// Preserve the stored area key for existing boards and imports.
export const areaLabel = (area: string) => area === 'CAD' ? 'Projeto' : area;

export const stages = [
  'Planejada',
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
  ownerIds?: string;
  parentTaskId?: string;
  robotPhase?: RobotPhase|'';
  cadUrl?: string;
  subsystemStart?: string;
  subsystemDue?: string;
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
  robotRoadmap?: Partial<Record<RobotPhase,RobotPlan>>;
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
        'Planejada',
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

export function taskOwnerIds(i:Item,items:Item[]):string[]{
 if(i.ownerIds!==undefined)return [...new Set(i.ownerIds.split('|').filter(Boolean))];
 if(i.ownerId&&items.some(p=>p.id===i.ownerId&&p.section==='Pessoas'))return [i.ownerId];
 const matches=items.filter(p=>p.section==='Pessoas'&&p.title.trim().toLocaleLowerCase('pt-BR')===i.owner.trim().toLocaleLowerCase('pt-BR'));
 return i.owner.trim()&&matches.length===1?[matches[0].id]:[];
}
export function taskOwnerNames(i:Item,items:Item[]):string[]{
 const ids=taskOwnerIds(i,items);
 return ids.length?ids.map(id=>items.find(p=>p.id===id&&p.section==='Pessoas')?.title).filter((n):n is string=>!!n):i.ownerIds===undefined&&i.owner.trim()?[i.owner]:[];
}
export const subtasks=(i:Item,items:Item[])=>items.filter(x=>x.section==='Tarefas'&&x.parentTaskId===i.id);
export function taskProgress(i:Item,items:Item[]){const children=subtasks(i,items);const done=children.filter(c=>c.status==='Concluído').length;return {total:children.length,done,percent:children.length?Math.round(done/children.length*100):i.status==='Concluído'?100:0}}
export function workTasks(items:Item[]){return items.filter(i=>i.section==='Tarefas'&&!subtasks(i,items).length)}
export function taskStructureError(items:Item[]):string|undefined{
 const byId=new Map(items.map(i=>[i.id,i]));
 for(const i of items){
  if(i.section!=='Tarefas')continue;
  if(i.ownerIds!==undefined){const ids=i.ownerIds.split('|').filter(Boolean);if(ids.length!==new Set(ids).size||ids.length>30||ids.some(id=>byId.get(id)?.section!=='Pessoas'))return 'Revise os responsáveis da tarefa.'}
  if(i.parentTaskId){const p=byId.get(i.parentTaskId);if(!p||p.section!=='Tarefas'||p.id===i.id||p.parentTaskId)return 'Escolha uma tarefa principal válida. Apenas um nível de subtarefas é permitido.';if(p.status==='Concluído'&&i.status!=='Concluído')return 'Reabra a tarefa principal antes de adicionar ou reabrir subtarefas.'}
 }
 const tasks=items.filter(i=>i.section==='Tarefas'),done=new Set<string>(),visiting=new Set<string>();
 function cycle(i:Item):boolean{if(visiting.has(i.id))return true;if(done.has(i.id))return false;visiting.add(i.id);for(const id of [...taskLinks(i),...subtasks(i,items).map(c=>c.id)]){const dep=byId.get(id);if(dep&&cycle(dep))return true}visiting.delete(i.id);done.add(i.id);return false}
 if(tasks.some(cycle))return 'Dependências e subtarefas formam um ciclo. Revise os vínculos.';
}

export const responsibilityGroups=[{area:'Mecânica',label:'Mecânicos'},{area:'CAD',label:'Projetistas'},{area:'Programação',label:'Programadores'}] as const;
export function activeResponsibles(items:Item[]){return items.filter(p=>p.section==='Pessoas'&&p.status==='Ativo')}
export function taskOwnerLabel(i:Item,items:Item[]):string{
 const ids=taskOwnerIds(i,items),active=activeResponsibles(items);
 if(!ids.length)return taskOwnerNames(i,items).join(', ');
 if(active.length&&active.every(p=>ids.includes(p.id))&&ids.every(id=>active.some(p=>p.id===id)))return 'Todos';
 const remaining=new Set(ids),labels:string[]=[];
 for(const group of responsibilityGroups){const members=active.filter(p=>p.area===group.area);if(members.length>1&&members.every(p=>remaining.has(p.id))){labels.push(group.label);members.forEach(p=>remaining.delete(p.id))}}
 for(const id of remaining){const person=items.find(p=>p.section==='Pessoas'&&p.id===id);if(person)labels.push(person.title)}
 return labels.join(', ');
}
