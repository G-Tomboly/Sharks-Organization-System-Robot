import type { Item } from './model';
import { priorities, quadrants } from './model';

type ViewProps = { items: Item[]; edit: (i: Item) => void };
export function Moscow({ items, edit }: ViewProps) {
  return (
    <div className="priorities">
      {[...priorities, 'A classificar'].map((label, index) => {
        const rows = items.filter((i) => (i.priority || 'A classificar') === label);
        return (
          <section className="panel" key={label}>
            <div className="panelHead">
              <h3>{label}</h3>
              <b>{rows.length}</b>
            </div>
            <p>
              {
                [
                  'Essencial para cumprir a meta.',
                  'Importante, com alternativa disponível.',
                  'Fazer se houver tempo.',
                  'Fora do escopo deste ciclo.',
                  'Abra a tarefa para definir sua prioridade.',
                ][index]
              }
            </p>
            {rows.map((i) => (
              <button key={i.id} className="row" onClick={() => edit(i)}>
                <span className="details">
                  <b>{i.title}</b>
                  <small>
                    {i.owner || i.area} · {i.date.split('-').reverse().join('/')}
                  </small>
                </span>
                <span className="badge">{i.status}</span>
              </button>
            ))}
          </section>
        );
      })}
    </div>
  );
}
export function Tournaments({
  items,
  edit,
  add,
  all,
}: ViewProps & { all: Item[]; add: (id: string) => void }) {
  const tournaments = all
    .filter((i) => i.section === 'Competição' && i.matchKind === 'Torneio')
    .sort((a, b) => a.date.localeCompare(b.date));
  const records = items.filter((i) => i.matchKind !== 'Torneio');
  const archived = records.filter((i) => !i.tournament);
  function entry(i: Item) {
    return (
      <button key={i.id} className="row" onClick={() => edit(i)}>
        <span className="details">
          <b>{i.title}</b>
          <small>
            {i.owner || 'Sem responsável'} · {i.date.split('-').reverse().join('/')}
          </small>
        </span>
        <span className="badge">{i.status}</span>
      </button>
    );
  }
  const shown = tournaments.filter((t) => items.includes(t) || records.some((i) => i.tournament === t.id));
  return (
    <div className="tournamentList">
      {shown.map((t) => {
        const linked = all.filter((i) => i.tournament === t.id);
        return (
          <section className="panel" key={t.id}>
            <div className="panelHead">
              <div>
                <h3>
                  <button onClick={() => edit(t)}>{t.title}</button>
                </h3>
                <small>
                  {t.date.split('-').reverse().join('/')}
                  {t.until && ' até ' + t.until.split('-').reverse().join('/')} ·{' '}
                  {t.location || 'Local a definir'} ·{' '}
                  {t.status === 'Verificado' ? 'Encerrado' : 'Em preparação'}
                </small>
              </div>
              <button onClick={() => add(t.id)}>+ Item de checklist</button>
            </div>
            <p>
              {linked.filter((i) => i.status === 'Verificado').length} de {linked.length} itens verificados
              · {t.owner || 'Sem responsável'}
            </p>
            {records.filter((i) => i.tournament === t.id).map(entry)}
          </section>
        );
      })}
      {!shown.length && (
        <section className="panel">
          <p>Nenhum torneio encontrado. Use “Novo torneio” para planejar o próximo evento.</p>
        </section>
      )}
      {!!archived.length && (
        <details className="panel">
          <summary>Histórico sem torneio · {archived.length}</summary>
          {archived.map(entry)}
        </details>
      )}
    </div>
  );
}

export function Eisenhower({ items, edit }: ViewProps) {
  const descriptions = [
    'Importante e urgente',
    'Importante e sem urgência',
    'Urgente e de menor impacto',
    'Menor impacto e sem urgência',
  ];
  return (
    <div className="priorities eisenhower">
      {[...quadrants, 'A classificar'].map((q, n) => {
        const tasks = items.filter(
          (i) => i.status !== 'Concluído' && (i.quadrant || 'A classificar') === q,
        );
        return (
          <section className="panel" key={q}>
            <div className="panelHead">
              <h3>{q}</h3>
              <b>{tasks.length}</b>
            </div>
            <p>{descriptions[n] || 'Abra a tarefa para avaliar a urgência e o impacto.'}</p>
            {tasks.map((i) => (
              <button className="row" key={i.id} onClick={() => edit(i)}>
                <span className="details">
                  <b>{i.title}</b>
                  <small>
                    {i.owner || i.area} · {i.date.split('-').reverse().join('/')}
                  </small>
                </span>
                <span className="badge">{i.status}</span>
              </button>
            ))}
          </section>
        );
      })}
    </div>
  );
}
