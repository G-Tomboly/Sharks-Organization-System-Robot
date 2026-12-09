'use client';
import { readiness, type Item } from './model';
type Props = { items: Item[]; all: Item[]; edit: (i: Item) => void };
export function Readiness({ items, all, edit }: Props) {
  return (
    <div className="unitCards">
      {items.map((i) => {
        const { status, test } = readiness(i, all);
        return (
          <section key={i.id} className="panel">
            <div className="panelHead">
              <h3>
                <button onClick={() => edit(i)}>{i.title}</button>
              </h3>
              <span className={'badge ' + (status === 'Validado no robô' ? 'b4' : 'b3')}>{status}</span>
            </div>
            <div className="unitBody">
              <small>Responsável</small>
              <strong>{i.owner || 'A definir'}</strong>
              <small>Configuração atual</small>
              <strong>{i.version || 'A definir'}</strong>
              <small>Teste de referência</small>
              {test ? (
                <>
                  <button onClick={() => edit(test)}>
                    {test.title} · {test.date.split('-').reverse().join('/')}
                  </button>
                  <span>
                    {test.status} · {test.environment || 'Ambiente não informado'} ·{' '}
                    {test.version || 'Versão não informada'}
                  </span>
                  {test.evidence && (
                    <a href={test.evidence} target="_blank" rel="noreferrer">
                      Abrir evidência
                    </a>
                  )}
                </>
              ) : (
                <span>Aguardando teste vinculado</span>
              )}
              {i.note && <p>{i.note}</p>}
            </div>
          </section>
        );
      })}
      {!items.length && <p>Cadastre um subsistema e vincule seus testes para acompanhar a prontidão.</p>}
    </div>
  );
}
export function Skills({ items, all, edit }: Props) {
  const people = all.filter((i) => i.section === 'Pessoas'),
    skills = [...new Set(items.map((i) => i.title.trim().toLocaleLowerCase('pt-BR')))].sort();
  return (
    <section className="panel planning">
      <div className="panelHead">
        <h3>Cobertura de habilidades</h3>
      </div>
      {skills.length ? (
        <div className="planScroll">
          <table>
            <thead>
              <tr>
                <th>Habilidade</th>
                {people.map((p) => (
                  <th key={p.id}>{p.title}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {skills.map((s) => (
                <tr key={s}>
                  <th>{items.find((i) => i.title.trim().toLocaleLowerCase('pt-BR') === s)?.title}</th>
                  {people.map((p) => {
                    const i = items.find(
                      (i) => i.person === p.id && i.title.trim().toLocaleLowerCase('pt-BR') === s,
                    );
                    return (
                      <td key={p.id}>{i ? <button onClick={() => edit(i)}>{i.status}</button> : '—'}</td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Cadastre os integrantes em Pessoas e registre o nível de cada habilidade.</p>
      )}
    </section>
  );
}
