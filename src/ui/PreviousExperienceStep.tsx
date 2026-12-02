import { pointsSpent, raiseCost, type PreviousExperienceRules } from '../engine/creation.ts';

interface Props {
  rules: PreviousExperienceRules;
  /** Points available — the book's, or a hero variant's. */
  points: number;
  baseSkills: Record<string, number>;
  skills: Record<string, number>;
  onSkills: (next: Record<string, number>) => void;
  baseProficiencies: Record<string, number>;
  proficiencies: Record<string, number>;
  onProficiencies: (next: Record<string, number>) => void;
}

/**
 * Previous Experience: points to raise skills and combat proficiencies
 * above what the culture gave, each rank paid for separately. Ranks can
 * be taken back down to where the culture left them, never below.
 */
export function PreviousExperienceStep({
  rules,
  points,
  baseSkills,
  skills,
  onSkills,
  baseProficiencies,
  proficiencies,
  onProficiencies,
}: Props) {
  const spent =
    pointsSpent(rules.skillCosts, baseSkills, skills) +
    pointsSpent(rules.proficiencyCosts, baseProficiencies, proficiencies);
  const left = points - spent;

  return (
    <div className="make-detail">
      <p className="make-teach">
        Before taking to the road, your hero learned a few things. You have <b>{points} points</b> to
        raise any skills or weapon skills, including ones you have no rank in yet. Each rank is paid
        for separately, and higher ranks cost more: a skill rank costs{' '}
        <b>{rules.skillCosts.join(', ')}</b> points for ranks 1 to {rules.skillCosts.length}; a weapon
        skill rank costs <b>{rules.proficiencyCosts.join(', ')}</b> for ranks 1 to{' '}
        {rules.proficiencyCosts.length}.
      </p>
      <p className={left === 0 ? 'make-points is-spent' : 'make-points'} role="status" aria-live="polite">
        <b>{left}</b> of {points} points left
      </p>

      <RankTable
        title="Skills"
        costs={rules.skillCosts}
        base={baseSkills}
        current={skills}
        left={left}
        onChange={(name, rank) => onSkills({ ...skills, [name]: rank })}
      />
      <RankTable
        title="Weapon skills"
        costs={rules.proficiencyCosts}
        base={baseProficiencies}
        current={proficiencies}
        left={left}
        onChange={(name, rank) => onProficiencies({ ...proficiencies, [name]: rank })}
      />
    </div>
  );
}

function RankTable({
  title,
  costs,
  base,
  current,
  left,
  onChange,
}: {
  title: string;
  costs: number[];
  base: Record<string, number>;
  current: Record<string, number>;
  left: number;
  onChange: (name: string, rank: number) => void;
}) {
  return (
    <div>
      <span className="label-caps">{title}</span>
      <ul className="make-pe-list">
        {Object.keys(current).map((name) => {
          const from = base[name] ?? 0;
          const rank = current[name] ?? 0;
          const nextCost = raiseCost(costs, rank, rank + 1);
          const canRaise = nextCost !== null && nextCost <= left;
          return (
            <li key={name} className={rank > from ? 'is-raised' : ''}>
              <span className="make-pe-name">{name}</span>
              <span className="make-pe-rank">
                {rank > from ? (
                  <>
                    {from} → <b>{rank}</b>
                  </>
                ) : (
                  <b>{rank}</b>
                )}
              </span>
              <button
                type="button"
                className="chip"
                disabled={rank <= from}
                aria-label={`Lower ${name}`}
                onClick={() => onChange(name, rank - 1)}
              >
                −
              </button>
              <button
                type="button"
                className="chip"
                disabled={!canRaise}
                aria-label={`Raise ${name}`}
                onClick={() => onChange(name, rank + 1)}
              >
                {nextCost === null ? 'max' : `+ ${nextCost} pt${nextCost === 1 ? '' : 's'}`}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
