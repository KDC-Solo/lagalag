import { describe, expect, it } from 'vitest';
import { createChronicle } from './chronicle.ts';
import { createCombat, endCombat } from './combat.ts';
import { advanceTale, beginTale, chapterProgress, closingText, currentChapter, taleProgress, TaleError, validateTale } from './tale.ts';
import type { Chronicle } from './types.ts';
import type { LandmarkVisit } from './landmark.ts';
import exampleRaw from '../../examples/tale-pack.example.json?raw';

const example = () => validateTale(JSON.parse(exampleRaw).tales[0]);

function visit(patch: Partial<LandmarkVisit>): LandmarkVisit {
  return {
    id: 'v', landmarkId: 'landmark-drowned-mill', startedAt: '2026-01-02T00:00:00.000Z', status: 'left', location: 'door',
    visited: [], revealed: [], flags: [], peopleMet: [], failures: 0, situationsDone: [], queue: [], councilProgress: null,
    ...patch,
  };
}

describe('tales, told a chapter at a time', () => {
  it('the invented example in examples/ validates, with an id from its name', () => {
    const tale = example();
    expect(tale.id).toBe('tale-the-lamplighter-s-errand');
    expect(tale.chapters).toHaveLength(4);
    expect(tale.chapters[3].until).toMatchObject({ kind: 'test', failureCost: { endurance: 1 } });
  });

  it('refuses a chapter that leads nowhere, or a goal it does not know', () => {
    const raw = JSON.parse(exampleRaw).tales[0];
    expect(() => validateTale({ ...raw, chapters: [{ ...raw.chapters[0], next: 'nowhere' }] })).toThrow(/nowhere/);
    expect(() => validateTale({ ...raw, chapters: [{ ...raw.chapters[0], until: { kind: 'dance' } }] })).toThrow(TaleError);
  });

  it('an arrival counts only from when the chapter began, or if you are there now', () => {
    const tale = example();
    const c = createChronicle();
    const state = beginTale(tale, c, new Date('2026-01-01T12:00:00Z'));
    const ch = currentChapter(tale, state)!;
    const before: Chronicle = { ...c, landmarkVisits: [visit({ startedAt: '2025-12-30T00:00:00.000Z' })] };
    expect(chapterProgress(ch, state, before, []).done).toBe(false);
    expect(chapterProgress(ch, state, { ...c, landmarkVisits: [visit({ startedAt: '2025-12-30T00:00:00.000Z', status: 'active' })] }, []).done).toBe(true);
    expect(chapterProgress(ch, state, { ...c, landmarkVisits: [visit({})] }, []).done).toBe(true);
  });

  it('lore found at any visit moves the tale on; a choice picks the next chapter', () => {
    const tale = example();
    const c = createChronicle();
    let state = advanceTale(tale, beginTale(tale, c), c);
    const ch = currentChapter(tale, state)!;
    expect(ch.id).toBe('the-empty-store');
    expect(chapterProgress(ch, state, { ...c, landmarkVisits: [visit({ revealed: ['old-tale'] })] }, []).done).toBe(true);
    expect(() => advanceTale(tale, state, c, 'the-dark-street')).toThrow(TaleError);
    state = advanceTale(tale, state, c, 'the-morning');
    expect(currentChapter(tale, state)!.id).toBe('the-morning');
    // Read on: done at once.
    expect(chapterProgress(currentChapter(tale, state)!, state, c, []).done).toBe(true);
    expect(state.done).toEqual(['the-dark-street', 'the-empty-store']);
  });

  it('a test tells its outcome before the closing, and the last chapter ends the tale', () => {
    const tale = example();
    const c = createChronicle();
    let state = { ...beginTale(tale, c), chapterId: 'the-cellar' };
    const ch = currentChapter(tale, state)!;
    expect(chapterProgress(ch, state, c, []).done).toBe(false);
    state = { ...state, test: 'failure' as const };
    expect(closingText(ch, state, { done: true })).toMatch(/^You swallow half the millpond.*\n\nInside sits Odo/s);
    state = advanceTale(tale, state, c);
    expect(state.finished).toBe(true);
    expect(currentChapter(tale, state)).toBeNull();
  });

  it('a fight chapter ends with its fight; losing tells the other closing', () => {
    const tale = validateTale({
      name: 'A Fight', about: 'x', chapters: [{
        id: 'f', title: 'F', opening: 'o', goal: 'g', closing: 'won', closingIfLost: 'lost',
        until: { kind: 'fight', name: 'Brawl', volleys: 0, foes: [{ count: 2, adversary: { id: 'a', name: 'Lout', attributeLevel: 2, endurance: 8, might: 1, hate: 1, parry: 0, armour: 0, attacks: [{ name: 'Fist', rating: 1, damage: 1, injury: 10, special: '' }], fellAbilities: '', sourceReference: '' } }] },
      }],
    });
    const c = createChronicle();
    const fight = createCombat({ name: 'Brawl', heroIds: [], foes: [] });
    const state = { ...beginTale(tale, c), combatId: fight.id };
    const ch = currentChapter(tale, state)!;
    expect(chapterProgress(ch, state, c, [fight]).done).toBe(false);
    const lost = chapterProgress(ch, state, c, [endCombat(fight, 'the Company has fallen')]);
    expect(closingText(ch, state, lost)).toBe('lost');
    expect(closingText(ch, state, chapterProgress(ch, state, c, [endCombat(fight, 'the louts run off')]))).toBe('won');
    // A lost fight can send the tale another way.
    const twoWays = validateTale({ name: 'T', about: 'x', chapters: [
      { ...tale.chapters[0], next: 'w', nextIfLost: 'l' },
      { id: 'w', title: 'W', opening: 'o', goal: 'g', closing: 'c', until: { kind: 'ready' } },
      { id: 'l', title: 'L', opening: 'o', goal: 'g', closing: 'c', until: { kind: 'ready' } },
    ] });
    expect(advanceTale(twoWays, state, c, undefined, new Date(), true).chapterId).toBe('l');
    expect(advanceTale(twoWays, state, c).chapterId).toBe('w');
  });

  it('a rest counts once a Fellowship Phase has begun; the player can always call a chapter done', () => {
    const tale = validateTale({ name: 'R', about: 'x', chapters: [{ id: 'r', title: 'R', opening: 'o', goal: 'g', closing: 'c', until: { kind: 'rest' } }] });
    const c = createChronicle();
    const state = beginTale(tale, c);
    const ch = currentChapter(tale, state)!;
    expect(chapterProgress(ch, state, c, []).done).toBe(false);
    expect(chapterProgress(ch, state, { ...c, phaseCount: 1 }, []).done).toBe(true);
    expect(chapterProgress(ch, { ...state, skipped: true }, c, []).done).toBe(true);
  });

  it('counts the chapters left along the longest way', () => {
    const tale = example();
    const c = createChronicle();
    expect(taleProgress(tale, beginTale(tale, c))).toEqual({ done: 0, total: 4 });
  });
});
