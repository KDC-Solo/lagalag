import type { Chronicle, Hero } from '../engine/types.ts';
import { deriveHeroStates } from '../engine/hero.ts';
import { ROLE_LABEL } from '../engine/road.ts';

/**
 * The whole company on one screen (PRD F1.4; audit of 85668c8, P1-07): each
 * hero's Endurance, Hope, Fatigue and Shadow, what ails them, and their jobs
 * on a journey under way. A name opens that hero's sheet.
 */
export function CompanyGlance({ chronicle, onOpen }: { chronicle: Chronicle; onOpen: (heroId: string) => void }) {
  const roles = chronicle.road?.roles ?? {};
  const onRoad = !!chronicle.road && Object.keys(roles).length > 0;
  return (
    <details className="company-glance" open>
      <summary>The company at a glance</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">Hero</th>
            <th scope="col">Endurance</th>
            <th scope="col">Hope</th>
            <th scope="col">Fatigue</th>
            <th scope="col">Shadow</th>
            <th scope="col">How they are</th>
            {onRoad && <th scope="col">On the road</th>}
          </tr>
        </thead>
        <tbody>
          {chronicle.company.map((h) => (
            <Row key={h.id} hero={h} active={h.id === chronicle.activeHeroId} jobs={onRoad ? roles[h.id] ?? [] : null} onOpen={onOpen} />
          ))}
        </tbody>
      </table>
    </details>
  );
}

function Row({ hero, active, jobs, onOpen }: { hero: Hero; active: boolean; jobs: string[] | null; onOpen: (id: string) => void }) {
  const r = hero.resources;
  const s = deriveHeroStates(hero);
  const ails = [s.weary && 'Weary', s.miserable && 'Miserable', hero.wounded && 'Wounded'].filter(Boolean).join(', ');
  return (
    <tr className={active ? 'is-active' : undefined}>
      <th scope="row">
        <button className="linklike" onClick={() => onOpen(hero.id)} aria-current={active ? 'true' : undefined}>
          {hero.name}
        </button>
      </th>
      <td>
        {r.endurance}/{r.enduranceMax}
      </td>
      <td>
        {r.hope}/{r.hopeMax}
      </td>
      <td>{r.fatigue}</td>
      <td>{s.shadow}</td>
      <td>{ails || 'Well'}</td>
      {jobs && <td>{jobs.map((j) => ROLE_LABEL[j as keyof typeof ROLE_LABEL]).join(', ') || 'None'}</td>}
    </tr>
  );
}
