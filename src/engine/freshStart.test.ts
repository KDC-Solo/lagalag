import { describe, expect, it } from 'vitest';
import { recordExperienceSpend, recordMilestoneAward } from './actions.ts';
import { addHero } from './company.ts';
import { createChronicle } from './chronicle.ts';
import { EXPERIENCE_MILESTONES } from './experience.ts';
import { createHero } from './hero.ts';
import { createLogEntry } from './log.ts';
import { chronicleForHeroes, heroAsTheySetOut } from './freshStart.ts';
import type { Chronicle, Hero, LogEntry } from './types.ts';

function hero(): Hero {
  const h = createHero({ name: 'Wren', culture: 'Invented folk', calling: 'Warden' });
  return {
    ...h,
    skills: { ...h.skills, Hunting: 2 },
    combatProficiencies: { Spears: 1 },
    valour: 1,
    wisdom: 1,
    resources: { ...h.resources, endurance: 20, enduranceMax: 20, hope: 10, hopeMax: 10 },
  };
}

describe('starting a new campaign with the same heroes', () => {
  it('gives back the ranks bought in play, newest first, and fills every pool', () => {
    let c: Chronicle = addHero(createChronicle(), hero());
    const id = c.company[0].id;
    const log: LogEntry[] = [];
    const step = (r: { chronicle: Chronicle; logEntry: LogEntry }) => {
      c = r.chronicle;
      log.push({ ...r.logEntry, timestamp: new Date(Date.UTC(2026, 0, log.length + 1)).toISOString() });
    };
    for (let i = 0; i < 12; i++) step(recordMilestoneAward(c, id, EXPERIENCE_MILESTONES[2]));
    step(recordExperienceSpend(c, id, 'skill', 12, { kind: 'skill', name: 'Hunting', newRank: 3 }));
    step(recordExperienceSpend(c, id, 'skill', 0, { kind: 'skill', name: 'Hunting', newRank: 4 }));
    step(recordExperienceSpend(c, id, 'adventure', 8, { kind: 'valour', newRank: 2 }));
    const played: Hero = {
      ...c.company[0],
      resources: { ...c.company[0].resources, endurance: 7, hope: 3, fatigue: 2, shadow: 4, shadowScars: 1 },
      wounded: true,
      injuryDays: 5,
    };

    const { hero: fresh, changes } = heroAsTheySetOut(played, log);
    expect(fresh.skills.Hunting).toBe(2);
    expect(fresh.valour).toBe(1);
    expect(fresh.combatProficiencies.Spears).toBe(1);
    expect(fresh.resources).toMatchObject({ endurance: 20, hope: 10, fatigue: 0, shadow: 0, shadowScars: 0 });
    expect(fresh).toMatchObject({ adventurePoints: 0, skillPoints: 0, wounded: false, injuryDays: 0 });
    expect(fresh.id).toBe(played.id);
    expect(changes).toContain('Hunting 4 → 2');
    expect(changes).toContain('Valour 2 → 1');
    expect(changes).toContain('wounds healed');
  });

  it('ignores another hero’s spends and says nothing of a hero already fresh', () => {
    const h = hero();
    const other = createLogEntry({
      type: 'resource-change',
      heroId: 'someone-else',
      payload: { currency: 'skill', cost: 4, target: { kind: 'skill', name: 'Hunting', newRank: 1 } },
    });
    const { hero: fresh, changes } = heroAsTheySetOut(h, [other]);
    expect(fresh.skills.Hunting).toBe(2);
    expect(changes).toEqual([]);
  });

  it('a fresh chronicle keeps the company and the table settings, nothing of the world', () => {
    const old: Chronicle = {
      ...addHero(createChronicle(), hero()),
      currentYear: 2965,
      currentLocation: 'Somewhere',
      diceInputMode: 'player-rolls',
      eyeAwareness: { enabled: true, score: 13, startingScore: 2, region: 'dark', huntModifier: 1 },
    };
    const next = chronicleForHeroes(old, old.company);
    expect(next.id).not.toBe(old.id);
    expect(next.company).toEqual(old.company);
    expect(next.activeHeroId).toBe(old.activeHeroId);
    expect(next.diceInputMode).toBe('player-rolls');
    expect(next.eyeAwareness).toMatchObject({ enabled: true, score: 2, startingScore: 2 });
    expect(next.currentYear).toBe(0);
    expect(next.currentLocation).toBe('');
  });
});
