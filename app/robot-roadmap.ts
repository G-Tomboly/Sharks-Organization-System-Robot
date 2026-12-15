import type {Item,Board} from './model';
export const ROBOT_PHASES=[
  {
    "id": "baby",
    "name": "Baby Shark",
    "subtitle": "Protótipo",
    "purpose": "Experimentar conceitos e reduzir incertezas antes de investir no robô definitivo.",
    "checks": [
      "Hipóteses e requisitos definidos",
      "Protótipos dos mecanismos testados",
      "Soluções comparadas e decisão registrada",
      "Interfaces mecânicas, elétricas e de software identificadas",
      "Aprendizados e riscos documentados"
    ]
  },
  {
    "id": "kid",
    "name": "Kid Shark",
    "subtitle": "Pré-torneio",
    "purpose": "Integrar os mecanismos escolhidos e validar o robô em condições próximas às de competição.",
    "checks": [
      "Projeto e interfaces integrados",
      "Mecanismos montados e funcionais",
      "Controles, sensores e autônomo testados",
      "Ensaios de ciclos e confiabilidade realizados",
      "Falhas prioritárias tratadas e plano de melhorias registrado"
    ]
  },
  {
    "id": "bot",
    "name": "Shark Bot",
    "subtitle": "Competição",
    "purpose": "Entregar o robô de competição com configuração estável, confiabilidade e preparação de torneio.",
    "checks": [
      "Configuração final e versões registradas",
      "Testes integrados no robô real concluídos",
      "Inspeção, segurança e regras verificadas pela equipe",
      "Treino de operadores e autônomos realizados",
      "Peças de reposição e manutenção planejadas",
      "Checklist de torneio e plano de contingência revisados"
    ]
  }
] as const;
export type RobotPhase=typeof ROBOT_PHASES[number]['id'];
export const phaseSections=['Tarefas','Testes','Subsistemas','Falhas','Compras','Documentação','Agenda do robô'];
export const phaseStatuses=['Planejado','Em desenvolvimento','Em validação','Aprovado'] as const;
export type RobotPlan={start:string;end:string;status:typeof phaseStatuses[number];owners:string[];goal:string;scope:string;deliverables:string;criteria:string;risks:string;budget:string;decisions:string;cad:string;checks:number[]};
export const blankRobotPlan=():RobotPlan=>({start:'',end:'',status:'Planejado',owners:[],goal:'',scope:'',deliverables:'',criteria:'',risks:'',budget:'',decisions:'',cad:'',checks:[]});
export function phaseOf(item:Item,items:Item[]):RobotPhase|''{if(item.parentTaskId){const parent=items.find(i=>i.id===item.parentTaskId);if(parent)return parent.robotPhase||''}return item.robotPhase||''}
export function phaseSummary(board:Board,id:RobotPhase){const p=ROBOT_PHASES.find(x=>x.id===id)!,plan=board.robotRoadmap?.[id]||blankRobotPlan(),items=board.items.filter(i=>phaseOf(i,board.items)===id),tasks=items.filter(i=>i.section==='Tarefas'),work=tasks.filter(i=>!board.items.some(c=>c.section==='Tarefas'&&c.parentTaskId===i.id)),tests=items.filter(i=>i.section==='Testes'),failures=items.filter(i=>i.section==='Falhas'&&i.status!=='Resolvida'),done=work.filter(i=>i.status==='Concluído').length,passed=tests.filter(i=>i.status==='Aprovado').length,checked=p.checks.filter((_,i)=>plan.checks.includes(i)).length;return {plan,items,tasks,work,tests,failures,done,passed,checked,totalChecks:p.checks.length,progress:work.length?Math.round(done*100/work.length):0,checkProgress:Math.round(checked*100/p.checks.length)}}
export function phaseError(plan:RobotPlan,id:RobotPhase,items:Item[]):string|undefined{const p=ROBOT_PHASES.find(x=>x.id===id)!;if(plan.start&&plan.end&&plan.start>plan.end)return 'O prazo não pode ser anterior ao início.';if(plan.owners.length>30||new Set(plan.owners).size!==plan.owners.length||plan.owners.some(id=>!items.some(i=>i.section==='Pessoas'&&i.id===id)))return 'Revise os responsáveis da fase.';if(plan.status==='Aprovado'&&(p.checks.some((_,i)=>!plan.checks.includes(i))||!plan.criteria.trim()||!plan.decisions.trim()))return 'Para aprovar a fase, complete o checklist e registre os critérios e a decisão.';if(plan.budget&&(!/^\d{1,9}(\.\d{1,2})?$/.test(plan.budget)))return 'Informe um orçamento válido em reais.';if(plan.cad){try{const url=new URL(plan.cad);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error()}catch{return 'Informe um link de projeto HTTP ou HTTPS válido.'}}}
export const phaseName=(id:RobotPhase|'')=>ROBOT_PHASES.find(p=>p.id===id)?.name||'Sem fase';
export function samePlan(a:RobotPlan|null,b:RobotPlan|null){if(!a||!b)return a===b;return JSON.stringify(Object.keys(a).sort().map(k=>[k,a[k as keyof RobotPlan]]))===JSON.stringify(Object.keys(b).sort().map(k=>[k,b[k as keyof RobotPlan]]))}

export const robotPlanKeys=Object.keys(blankRobotPlan()) as (keyof RobotPlan)[];
export function applyPlanChanges(base:RobotPlan|null,local:RobotPlan,remote:RobotPlan):RobotPlan{
 const previous=base||blankRobotPlan();const updates=Object.fromEntries(robotPlanKeys.filter(k=>JSON.stringify(previous[k])!==JSON.stringify(local[k])).map(k=>[k,local[k]]));
 return {...remote,...updates};
}
