import { describe, expect, it } from 'vitest';
import { createHeroFromChoices, finalAttributes } from './hero.ts';
import { CultureError, culturePicture, deriveEndurance, deriveHope, deriveParry, validateCalling, validateCulture } from './culture.ts';
import type { Calling, Culture } from './culture.ts';
import { validateCreationRules, validateHeroVariant } from './creation.ts';
import { validateArmour, validateWeapon } from './gear.ts';
import examplePackRaw from '../../examples/culture-pack.example.json?raw';

// Invented data throughout — real cultures come from the player's own
// rulebook and never enter the repo.
const culture: Culture = {
  id: 'c1',
  name: 'Testfolk',
  sourceReference: 'my notes',
  summary: 'A folk for tests.',
  description: 'Para one.\n\nPara two.',
  characteristics: '',
  adventuringAge: { min: 18, max: 40 },
  blessing: { name: 'Steady', text: 'A rule.' },
  bonusAttributePoints: 0,
  traits: [{ name: 'Short', text: 'No great bows.' }],
  standardOfLiving: { tier: 'Common', text: '' },
  gearRestrictions: { allowedWeapons: [], forbiddenGear: ['Great Bow'] },
  extraUsefulItems: 0,
  attributeSets: [
    { roll: 1, strength: 5, heart: 7, wits: 2 },
    { roll: 2, strength: 4, heart: 6, wits: 4 },
  ],
  derived: { endurance: 20, hope: 8, parry: 12 },
  skills: { Awe: 1, Battle: 2, Travel: 3 },
  favouredSkillChoices: ['Awe', 'Battle'],
  combatProficiencies: [
    { rank: 2, choices: ['Axes', 'Swords'] },
    { rank: 1, choices: ['Axes', 'Bows', 'Spears', 'Swords'] },
  ],
  distinctiveFeatures: ['Bold', 'Fair', 'Proud'],
  distinctiveFeatureCount: 2,
  languages: '',
  names: [{ label: 'Given names', names: ['Ann'] }],
  culturalVirtues: [],
};

const calling: Calling = {
  id: 'k1',
  name: 'Guardian',
  sourceReference: 'my notes',
  description: '',
  favouredSkillChoices: ['Awareness', 'Healing', 'Insight'],
  favouredSkillCount: 2,
  additionalFeature: { name: 'Beast-lore', text: 'Knows beasts.', choices: ['Wolves', 'Bears'] },
  shadowPath: { name: 'The Gloom', text: 'Despair.' },
};

describe('derived stats follow the culture, not a fixed formula', () => {
  it("adds the culture's own base to the attribute", () => {
    expect(deriveEndurance(culture, 5)).toBe(25);
    expect(deriveHope(culture, 7)).toBe(15);
    expect(deriveParry(culture, 2)).toBe(14);
  });
});

describe('createHeroFromChoices (F1.1)', () => {
  it('applies attributes, culture skills, proficiencies and derived stats', () => {
    const hero = createHeroFromChoices({
      name: 'Beran',
      culture,
      callings: [calling],
      attributeSet: culture.attributeSets[0],
      favouredSkills: ['Awe', 'Healing', 'Insight'],
      distinctiveFeatures: ['Bold', 'Proud'],
      combatProficiencies: { Axes: 2, Bows: 1 },
      additionalFeatureChoices: { k1: 'Wolves' },
      age: 25,
    });
    expect(hero.attributes).toEqual({ strength: 5, heart: 7, wits: 2 });
    expect(hero.resources.endurance).toBe(25);
    expect(hero.resources.hope).toBe(15);
    expect(hero.parry).toBe(14);
    expect(hero.culture).toBe('Testfolk');
    expect(hero.calling).toBe('Guardian');
    expect(hero.skills.Battle).toBe(2);
    expect(hero.favouredSkills).toEqual(['Awe', 'Healing', 'Insight']);
    expect(hero.combatProficiencies).toEqual({ Axes: 2, Bows: 1 });
    expect(hero.distinctiveFeatures).toEqual(['Bold', 'Proud', 'Beast-lore (Wolves)']);
    expect(hero.age).toBe(25);
    expect(hero.culturalBlessing).toEqual({ name: 'Steady', text: 'A rule.' });
    expect(hero.shadowPaths).toEqual([{ name: 'The Gloom', text: 'Despair.' }]);
    expect(hero.valour).toBe(1);
    expect(hero.standardOfLiving).toBe('Common');
  });

  it('starts Valour and Wisdom at 1, as every new hero does', () => {
    const hero = createHeroFromChoices({
      name: 'X',
      culture,
      callings: [],
      attributeSet: culture.attributeSets[0],
      favouredSkills: [],
      distinctiveFeatures: [],
    });
    expect(hero.valour).toBe(1);
    expect(hero.wisdom).toBe(1);
  });

  it('applies a blessing attribute bonus before working out derived stats', () => {
    const kingly = { ...culture, bonusAttributePoints: 1 };
    expect(finalAttributes(kingly, kingly.attributeSets[0], 'wits')).toEqual({ strength: 5, heart: 7, wits: 3 });
    const hero = createHeroFromChoices({
      name: 'X',
      culture: kingly,
      callings: [],
      attributeSet: kingly.attributeSets[0],
      bonusAttribute: 'strength',
      favouredSkills: [],
      distinctiveFeatures: [],
    });
    expect(hero.attributes.strength).toBe(6);
    expect(hero.resources.endurance).toBe(26);
  });

  it('ignores a bonus pick when the culture grants none', () => {
    expect(finalAttributes(culture, culture.attributeSets[0], 'heart').heart).toBe(7);
  });

  it('keeps skills the culture never mentions, so house rules survive', () => {
    const hero = createHeroFromChoices({
      name: 'X',
      culture,
      callings: [],
      attributeSet: culture.attributeSets[1],
      favouredSkills: [],
      distinctiveFeatures: [],
    });
    expect(hero.skills.Lore).toBe(0);
    expect(Object.keys(hero.skills).length).toBeGreaterThan(3);
  });

  it("adds the calling's feature without duplicating it, and de-duplicates favoured skills", () => {
    const plain = { ...calling, additionalFeature: { ...calling.additionalFeature, choices: [] } };
    const hero = createHeroFromChoices({
      name: 'X',
      culture,
      callings: [plain],
      attributeSet: culture.attributeSets[0],
      favouredSkills: ['Awe', 'Awe'],
      distinctiveFeatures: ['Bold', 'Beast-lore'],
    });
    expect(hero.distinctiveFeatures).toEqual(['Bold', 'Beast-lore']);
    expect(hero.favouredSkills).toEqual(['Awe']);
  });
});

describe('validation is the import boundary', () => {
  it('accepts a well-formed culture and calling unchanged', () => {
    expect(validateCulture(JSON.parse(JSON.stringify(culture)))).toEqual(culture);
    expect(validateCalling(JSON.parse(JSON.stringify(calling)))).toEqual(calling);
  });

  it('fills defaults for the optional fields', () => {
    const minimal = {
      id: 'm',
      name: 'Minimal',
      blessing: { name: 'B', text: '' },
      standardOfLiving: { tier: 'Poor', text: '' },
      attributeSets: [{ roll: 1, strength: 1, heart: 1, wits: 1 }],
      derived: { endurance: 1, hope: 1, parry: 1 },
      skills: {},
      distinctiveFeatures: ['Odd'],
    };
    const c = validateCulture(minimal);
    expect(c.distinctiveFeatureCount).toBe(2);
    expect(c.bonusAttributePoints).toBe(0);
    expect(c.traits).toEqual([]);
    expect(c.names).toEqual([]);
    expect(c.adventuringAge).toEqual({});
  });

  it("keeps a blessing's effects the app applies, and nothing else", () => {
    const halved = validateCulture({ ...culture, blessing: { name: 'B', text: '', effects: { halveArmourLoad: true, other: 1 } } });
    expect(halved.blessing.effects).toEqual({ halveArmourLoad: true });
    expect(validateCulture(culture).blessing.effects).toBeUndefined();
  });

  it('keeps a named picture and drops a blank one', () => {
    expect(validateCulture({ ...culture, picture: 'folk-art' }).picture).toBe('folk-art');
    expect('picture' in validateCulture({ ...culture, picture: '  ' })).toBe(false);
  });

  it("finds a hero's picture through their culture's name", () => {
    const art = { id: 'folk-art', name: 'Invented folk' };
    const withArt = { ...culture, picture: 'folk-art' };
    expect(culturePicture(` ${culture.name.toUpperCase()} `, [withArt], [art])).toBe(art);
    expect(culturePicture(culture.name, [culture], [art])).toBeUndefined();
    expect(culturePicture(culture.name, [withArt], [])).toBeUndefined();
    expect(culturePicture('Someone else', [withArt], [art])).toBeUndefined();
  });

  it('rejects a culture with no attribute sets or malformed ones', () => {
    expect(() => validateCulture({ ...culture, attributeSets: [] })).toThrow(CultureError);
    expect(() => validateCulture({ ...culture, attributeSets: [{ roll: 1, strength: 'x' }] })).toThrow(
      /strength/,
    );
  });

  it('rejects missing names, ids and required sections', () => {
    expect(() => validateCulture({ ...culture, name: ' ' })).toThrow(/name/);
    expect(() => validateCalling({ ...calling, id: '' })).toThrow(/id/);
    expect(() => validateCulture({ ...culture, blessing: undefined })).toThrow(/blessing/);
    expect(() => validateCulture({ ...culture, standardOfLiving: 'Common' })).toThrow(/standardOfLiving/);
    expect(() => validateCalling({ ...calling, shadowPath: 'Gloom' })).toThrow(/shadowPath/);
  });

  it('names the field when an optional one is malformed', () => {
    expect(() => validateCulture({ ...culture, traits: [{ text: 'x' }] })).toThrow(/traits\[0\]\.name/);
    expect(() => validateCulture({ ...culture, combatProficiencies: [{ choices: [] }] })).toThrow(/rank/);
    expect(() => validateCulture({ ...culture, names: [{ label: 'x', names: 'Ann' }] })).toThrow(/names/);
  });

  it('accepts the documented example pack (examples/culture-pack.example.json)', () => {
    const pack = JSON.parse(examplePackRaw);
    for (const c of pack.cultures) expect(() => validateCulture(c)).not.toThrow();
    for (const k of pack.callings) expect(() => validateCalling(k)).not.toThrow();
    expect(() => validateCreationRules(pack.creationRules)).not.toThrow();
    for (const v of pack.heroVariants) expect(() => validateHeroVariant(v)).not.toThrow();
    for (const w of pack.weapons) expect(() => validateWeapon(w)).not.toThrow();
    for (const a of pack.armour) expect(validateArmour(a).slot).toBe(a.slot);
  });
});

describe('createHeroFromChoices with Previous Experience, gear and a variant', () => {
  it('takes the final ranks, both callings, gear and the variant', () => {
    const second: Calling = {
      ...calling,
      id: 'k2',
      name: 'Seeker',
      additionalFeature: { name: 'Map-lore', text: '', choices: [] },
      shadowPath: { name: 'The Wander', text: '' },
    };
    const hero = createHeroFromChoices({
      name: 'Old One',
      culture,
      callings: [calling, second],
      attributeSet: culture.attributeSets[0],
      favouredSkills: ['Awe'],
      distinctiveFeatures: ['Bold'],
      combatProficiencies: { Axes: 2 },
      skillRanks: { Awe: 3, Lore: 1 },
      proficiencyRanks: { Axes: 3, Bows: 1 },
      additionalFeatureChoices: { k1: 'Bears' },
      variant: {
        id: 'v',
        name: 'Old One',
        sourceReference: '',
        summary: '',
        description: '',
        cultures: ['Testfolk'],
        extraFavouredSkills: 1,
        callingCount: 2,
        previousExperiencePoints: 20,
        valour: 3,
        wisdom: 3,
        startingVirtues: 3,
        startingRewards: 3,
        minCommonVirtues: 1,
        effects: { extraMainActions: 1, halveEnduranceLoss: true, halveFatigueGain: true, resilientWounds: true },
        rules: [{ name: 'Tireless', text: 'Halve Fatigue.' }],
      },
      gear: ['A lamp (Scan)'],
    });
    expect(hero.calling).toBe('Guardian & Seeker');
    expect(hero.skills.Awe).toBe(3);
    expect(hero.skills.Lore).toBe(1);
    expect(hero.combatProficiencies).toEqual({ Axes: 3, Bows: 1 });
    expect(hero.distinctiveFeatures).toEqual(['Bold', 'Beast-lore (Bears)', 'Map-lore']);
    expect(hero.shadowPaths?.map((p) => p.name)).toEqual(['The Gloom', 'The Wander']);
    expect(hero.valour).toBe(3);
    expect(hero.wisdom).toBe(3);
    expect(hero.variant?.rules).toEqual([{ name: 'Tireless', text: 'Halve Fatigue.' }]);
    expect(hero.variant?.effects.halveFatigueGain).toBe(true);
    expect(hero.gear).toEqual(['A lamp (Scan)']);
  });
});

describe('starting Virtues apply their plain-number effects', () => {
  const virtue = (name: string, effects: Record<string, unknown>) => ({ name, text: '', effects });
  it('raises Hope, Endurance (or Wisdom if higher), Parry, Favoured skills and lowers a TN', () => {
    const hero = createHeroFromChoices({
      name: 'X',
      culture,
      callings: [],
      attributeSet: culture.attributeSets[0],
      favouredSkills: ['Awe'],
      distinctiveFeatures: [],
      virtues: [
        { rule: virtue('Spark', { hope: 2 }) },
        { rule: virtue('Grit', { endurance: 2, enduranceAtLeastWisdom: true }) },
        { rule: virtue('Dodge', { parry: 1 }) },
        { rule: virtue('Knack', { favouredSkills: 2 }), favouredSkills: ['Lore', 'Song'] },
        { rule: virtue('Edge', { lowerAttributeTn: 1 }), tnAttribute: 'wits' },
      ],
    });
    expect(hero.resources.hope).toBe(15 + 2);
    expect(hero.resources.endurance).toBe(25 + 2); // Wisdom 1 < 2
    expect(hero.parry).toBe(14 + 1);
    expect(hero.favouredSkills).toEqual(['Awe', 'Lore', 'Song']);
    expect(hero.targetNumberModifiers).toEqual({ wits: -1 });
    expect(hero.virtues).toEqual(['Spark', 'Grit', 'Dodge', 'Knack', 'Edge']);
  });
});
