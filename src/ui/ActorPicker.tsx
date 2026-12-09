import type { Hero } from '../engine/types.ts';
import { deriveHeroStates } from '../engine/hero.ts';

/**
 * Who makes this roll, chosen where the roll is (audit of 85668c8, P1-07):
 * each hero with their best rank in the skills it allows and what ails them,
 * so the player picks without going back to the Company tab. Suggests,
 * never chooses: the active hero stays until the player picks another.
 */
export function ActorPicker({
  company,
  activeId,
  skills,
  onPick,
}: {
  company: Hero[];
  activeId: string;
  /** The skills this roll allows (a hero's best among them is shown). */
  skills: string[];
  onPick: (heroId: string) => void;
}) {
  if (company.length < 2) return null;
  const best = (h: Hero) => {
    const ranked = skills.map((s) => ({ s, r: h.skills[s] ?? (s === 'Valour' ? h.valour : s === 'Wisdom' ? h.wisdom : 0) }));
    return ranked.sort((a, b) => b.r - a.r)[0];
  };
  const top = Math.max(...company.map((h) => best(h)?.r ?? 0));
  return (
    <fieldset className="actor-picker">
      <legend>Who tries?</legend>
      <div className="actor-chips">
        {company.map((h) => {
          const b = best(h);
          const st = deriveHeroStates(h);
          const ails = [st.weary && 'Weary', st.miserable && 'Miserable', h.wounded && 'Wounded'].filter(Boolean).join(', ');
          return (
            <button
              key={h.id}
              className={`chip actor-chip${h.id === activeId ? ' is-chosen' : ''}`}
              aria-pressed={h.id === activeId}
              onClick={() => onPick(h.id)}
            >
              <span className="actor-name">{h.name}</span>
              {b && (
                <span className="actor-rank">
                  {b.s} {b.r}
                  {b.r === top && top > 0 ? ' · best' : ''}
                </span>
              )}
              {ails && <span className="actor-ails">{ails}</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
