import { describe, expect, it } from 'vitest';
import {
  applyRewardToArmour,
  applyRewardToWeapon,
  gearKind,
  halveRoundUp,
  meetsStandard,
  pointsSpent,
  raiseCost,
  standardRow,
  validateCreationRules,
  validateHeroVariant,
  variantAllows,
  type CreationRules,
} from './creation.ts';
import { cultureAllowsGear, CultureError, type Culture } from './culture.ts';

// Invented numbers — the real tables come from the player's own books.
const rules: CreationRules = validateCreationRules({
  sourceReference: 'my notes',
  proficiencies: ['Clubs', 'Slings'],
  standardsOfLiving: [
    { tier: 'Poor', usefulItems: 0, mount: 'none', mountVigour: 0 },
    { tier: 'Middling', usefulItems: 2, mount: 'a mule', mountVigour: 1 },
    { tier: 'Wealthy', usefulItems: 3, mount: 'a horse', mountVigour: 2 },
  ],
  previousExperience: { points: 8, skillCosts: [1, 2, 4], proficiencyCosts: [3, 5], text: '' },
  startingGear: { text: '', usefulItemExamples: ['A lamp (Scan)'] },
  distinctiveFeatures: [{ name: 'Steady', text: 'Hard to rattle.' }],
});

describe('Previous Experience costs', () => {
  it('pays for each rank individually', () => {
    expect(raiseCost([1, 2, 4], 0, 1)).toBe(1);
    expect(raiseCost([1, 2, 4], 1, 3)).toBe(2 + 4);
    expect(raiseCost([1, 2, 4], 0, 3)).toBe(7);
  });

  it('costs nothing to stay put, and refuses ranks beyond the table', () => {
    expect(raiseCost([1, 2, 4], 2, 2)).toBe(0);
    expect(raiseCost([1, 2, 4], 2, 4)).toBeNull();
  });

  it('totals only what was raised above the starting ranks', () => {
    const base = { Lore: 1, Song: 0, Craft: 2 };
    const final = { Lore: 3, Song: 1, Craft: 2 };
    expect(pointsSpent([1, 2, 4], base, final)).toBe(2 + 4 + 1);
  });
});

describe('Standard of Living', () => {
  it('looks a row up by tier, ignoring case', () => {
    expect(standardRow(rules, 'middling')?.usefulItems).toBe(2);
    expect(standardRow(rules, 'Unknown')).toBeNull();
  });

  it('checks gear minimums against the tier order', () => {
    expect(meetsStandard(rules, 'Middling', 'Middling')).toBe(true);
    expect(meetsStandard(rules, 'Poor', 'Middling')).toBe(false);
    expect(meetsStandard(rules, 'Wealthy', 'Middling')).toBe(true);
    expect(meetsStandard(rules, 'Poor', '')).toBe(true);
  });
});

describe('validation', () => {
  it('fills defaults', () => {
    expect(rules.startingGear.weaponsPerProficiency).toBe(1);
    expect(rules.distinctiveFeatures[0].name).toBe('Steady');
  });

  it('rejects a malformed cost table', () => {
    expect(() =>
      validateCreationRules({ standardsOfLiving: [], previousExperience: { points: 1, skillCosts: [], proficiencyCosts: [1] } }),
    ).toThrow(/skillCosts/);
  });

  it('requires a variant to name the cultures that may take it', () => {
    const v = { id: 'v', name: 'Old One', previousExperiencePoints: 20 };
    expect(() => validateHeroVariant(v)).toThrow(CultureError);
    const ok = validateHeroVariant({ ...v, cultures: ['Testfolk'], callingCount: 2 });
    expect(ok.callingCount).toBe(2);
    expect(ok.valour).toBe(1);
    expect(variantAllows(ok, 'testfolk')).toBe(true);
    expect(variantAllows(ok, 'Others')).toBe(false);
  });
});

describe('culture gear restrictions', () => {
  const culture = {
    gearRestrictions: { allowedWeapons: ['Sling', 'Club'], forbiddenGear: ['Great Shield'] },
  } as Culture;

  it('limits weapons to the allowed list when one is given', () => {
    expect(cultureAllowsGear(culture, 'club', true)).toBe(true);
    expect(cultureAllowsGear(culture, 'Great Axe', true)).toBe(false);
  });

  it('forbids named armour regardless of the weapon list', () => {
    expect(cultureAllowsGear(culture, 'Great Shield', false)).toBe(false);
    expect(cultureAllowsGear(culture, 'Helm', false)).toBe(true);
  });
});

describe('Rewards change the item they are set on', () => {
  const sword = { id: 'w', name: 'Blade', damage: 4, injury: '16 (1h)/18 (2h)', load: 2, proficiency: 'Swords', notes: '', sourceReference: '' };
  const coat = { id: 'a', name: 'Coat', slot: 'armour' as const, protection: 3, parry: 0, load: 1, type: '', minStandardOfLiving: '', protectionBonus: 0, notes: '', sourceReference: '' };
  const reward = (effects: Record<string, unknown>, appliesTo = ['weapon']) =>
    validateCreationRules({
      standardsOfLiving: [],
      previousExperience: { points: 1, skillCosts: [1], proficiencyCosts: [1] },
      startingRewards: [{ name: 'Mark', text: '', appliesTo, effects }],
    }).startingRewards[0];

  it('raises damage and every injury rating, and marks the name', () => {
    const w = applyRewardToWeapon(sword, reward({ injury: 2, damage: 1 }));
    expect(w.injury).toBe('18 (1h)/20 (2h)');
    expect(w.damage).toBe(5);
    expect(w.name).toBe('Blade (Mark)');
  });

  it('never takes load below zero, and carries notes and protection bonuses', () => {
    const a = applyRewardToArmour(coat, reward({ loadReduction: 2, protectionBonus: 2, note: 'Snug' }, ['armour']));
    expect(a.load).toBe(0);
    expect(a.protectionBonus).toBe(2);
    expect(a.notes).toBe('Snug');
    expect(gearKind(a)).toBe('armour');
    expect(gearKind(sword)).toBe('weapon');
  });

  it('rejects a reward with no valid gear kind', () => {
    expect(() => reward({}, ['boots'])).toThrow(/appliesTo/);
  });

  it('halves the way the books do, rounding up', () => {
    expect(halveRoundUp(5)).toBe(3);
    expect(halveRoundUp(4)).toBe(2);
    expect(halveRoundUp(1)).toBe(1);
  });
});
