import { describe, expect, it } from 'vitest';
import {
  acceptQuest,
  choosePatron,
  endQuest,
  nextQuestIndex,
  PatronError,
  patronsForCompany,
  questIndexForRoll,
  rollQuestIndex,
  updateQuest,
  validatePatron,
} from './patron.ts';
import { milestoneLimits } from './milestoneEvidence.ts';
import { createLogEntry } from './log.ts';
import examplePackRaw from '../../examples/patron-pack.example.json?raw';

// Invented patrons: no book text in the repo.
const raw = {
  name: 'Odo the Lamplighter',
  about: 'Keeps the lamps of an invented town and worries about the dark.',
  agenda: 'Keep the lights burning.',
  favouredCallings: ['Warden', 'Scholar'],
  fellowshipBonus: 1,
  advantage: 'Once a season, a lamp is lit for you.',
  foundAt: [{ name: 'The Lamp House', x: 0.4, y: 0.5 }],
  quests: ['Find the oil.', 'Mend the wick.', 'Guard the tower.', 'Seek the old flame.', 'Carry a light east.', 'Learn who put out the lamps.'],
  sourceReference: 'Invented, p.0',
};
const other = { ...raw, name: 'Mira of the Ferry', favouredCallings: ['Captain'] };

describe('patrons', () => {
  it('the invented example pack in examples/ validates', () => {
    const patrons = JSON.parse(examplePackRaw).patrons.map(validatePatron);
    expect(patrons).toHaveLength(2);
    expect(patrons[1].fellowshipBonus).toBe(0);
  });

  it('validates a patron and gives it an id from its name', () => {
    const p = validatePatron(raw);
    expect(p.id).toBe('patron-odo-the-lamplighter');
    expect(p.foundAt[0]).toEqual({ name: 'The Lamp House', x: 0.4, y: 0.5 });
  });

  it('refuses a patron without exactly six quests', () => {
    expect(() => validatePatron({ ...raw, quests: raw.quests.slice(0, 5) })).toThrow(PatronError);
  });

  it('a Success die picks the quest: 1 is the first, 6 the last', () => {
    expect(questIndexForRoll(1)).toBe(0);
    expect(questIndexForRoll(6)).toBe(5);
    expect(() => questIndexForRoll(7)).toThrow(PatronError);
    for (let i = 0; i < 50; i++) expect(rollQuestIndex()).toBeGreaterThanOrEqual(0);
  });

  it('takes quests in order, skipping the ones already done', () => {
    const p = validatePatron(raw);
    let s = choosePatron(null, p);
    expect(nextQuestIndex(s)).toBe(0);
    s = acceptQuest(s, p, 0, 'next', new Date('2026-01-01'));
    expect(s.quest?.text).toBe('Find the oil.');
    expect(() => acceptQuest(s, p, 1, 'next')).toThrow(/Finish/);
    s = updateQuest(s, { destination: { name: 'The Oil Cellars' } });
    expect(s.quest?.destination?.name).toBe('The Oil Cellars');
    s = endQuest(s);
    expect(s.quest).toBeNull();
    expect(nextQuestIndex(s)).toBe(1);
  });

  it('a new patron starts afresh; the same patron keeps its record', () => {
    const p = validatePatron(raw);
    const q = validatePatron(other);
    const s = endQuest(acceptQuest(choosePatron(null, p), p, 2, 'chosen'));
    expect(choosePatron(s, p)).toBe(s);
    expect(choosePatron(s, q)).toEqual({ patronId: q.id, patronName: q.name, quest: null, done: [] });
  });

  it('puts the patrons who favour the company’s Callings first', () => {
    const list = patronsForCompany([validatePatron(other), validatePatron(raw)], ['scholar']);
    expect(list[0].patron.name).toBe('Odo the Lamplighter');
    expect(list[0].matches).toEqual(['Scholar']);
    expect(list[1].matches).toEqual([]);
  });

  it('quests taken and finished count towards the Experience milestones', () => {
    const log = [
      createLogEntry({ type: 'prose', prose: 'took', payload: { patronQuest: 'accepted' } }),
      createLogEntry({ type: 'prose', prose: 'done', payload: { patronQuest: 'completed' } }),
    ];
    const limits = milestoneLimits({ since: null, combats: [], visits: [], landmarks: [], log });
    expect(limits['Accept a mission from a patron'].max).toBe(1);
    expect(limits["Complete a patron's mission"].max).toBe(1);
  });
});
