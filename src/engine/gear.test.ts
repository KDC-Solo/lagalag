import { describe, expect, it } from 'vitest';
import {
  GearError,
  injuryOptions,
  totalLoad,
  shieldParry,
  totalProtection,
  validateAdversaryTemplate,
  validateArmour,
  validateWeapon,
  type Armour,
  type Weapon,
} from './gear.ts';
import { foeFromTemplate } from './combat.ts';

const sword: Weapon = {
  id: 'w1', name: 'Sword', damage: 4, injury: '16', load: 2,
  proficiency: 'Swords', notes: '', sourceReference: 'p.52',
};
const longSword: Weapon = { ...sword, id: 'w2', name: 'Long Sword', damage: 5, injury: '16 (1h)/18 (2h)', load: 3 };
const mail: Armour = { id: 'a1', name: 'Mail-shirt', slot: 'armour', protection: 3, parry: 0, load: 9, type: 'Mail', minStandardOfLiving: 'Common', protectionBonus: 0, notes: '', sourceReference: 'p.52' };
const helm: Armour = { ...mail, id: 'a2', name: 'Helm', slot: 'helm', protection: 1, load: 4, type: 'Headgear', minStandardOfLiving: '' };
const buckler: Armour = { ...mail, id: 'a4', name: 'Buckler', slot: 'shield', protection: 0, parry: 1, load: 2, type: 'Shield', minStandardOfLiving: '' };
const shield: Armour = { ...buckler, id: 'a5', name: 'Shield', parry: 2, load: 4 };

describe('protection totals', () => {
  it('takes the best suit and adds a helm; shields add no protection', () => {
    expect(totalProtection([mail, helm, shield])).toBe(4);
    expect(totalProtection([mail])).toBe(3);
    expect(totalProtection([mail, helm])).toBe(4);
    // Two suits don't stack — you wear the better one.
    expect(totalProtection([mail, { ...mail, id: 'a3', protection: 2 }])).toBe(3);
    expect(totalProtection([])).toBe(0);
  });

  it('takes the parry bonus of the best shield only', () => {
    expect(shieldParry([mail, buckler, shield])).toBe(2);
    expect(shieldParry([mail])).toBe(0);
  });

  it('sums load across weapons and armour', () => {
    expect(totalLoad([sword, longSword], [mail, helm])).toBe(2 + 3 + 9 + 4);
  });

  it('halves worn armour and helms, rounding up, but not shields, when a blessing says so', () => {
    expect(totalLoad([sword], [mail, helm, shield], true)).toBe(2 + 5 + 2 + shield.load);
  });
});

describe('injuryOptions', () => {
  it('returns every rating for grip-dependent weapons', () => {
    expect(injuryOptions(sword)).toEqual(['16']);
    expect(injuryOptions(longSword)).toEqual(['16', '1', '18', '2']);
  });
});

describe('validation (the import boundary)', () => {
  it('accepts well-formed entries', () => {
    expect(validateWeapon({ ...sword })).toEqual(sword);
    expect(validateArmour({ ...mail })).toEqual(mail);
  });

  it('rejects anything without an id or name', () => {
    expect(() => validateWeapon({ name: 'x' })).toThrow(GearError);
    expect(() => validateArmour({ id: 'a', name: '  ' })).toThrow(/name/);
    expect(() => validateAdversaryTemplate(null)).toThrow(GearError);
  });

  it('coerces missing numbers rather than exploding, so partial packs still load', () => {
    const w = validateWeapon({ id: 'w', name: 'Odd' });
    expect(w.damage).toBe(0);
    expect(w.injury).toBe('');
  });
});

describe('foeFromTemplate', () => {
  it('spawns a live foe with its stat block structured, leaving the template alone', () => {
    const template = validateAdversaryTemplate({
      id: 't1', name: 'Orc Soldier', attributeLevel: 4, endurance: 12,
      might: 1, hate: 2, parry: 3, armour: 2,
      attacks: [{ name: 'Axe', rating: 3, damage: 5, injury: 18, special: 'Pierce, Break Shield' }],
      fellAbilities: 'Hate Sunlight',
    });
    const live = foeFromTemplate(template);
    expect(live).toMatchObject({ name: 'Orc Soldier', endurance: 12, enduranceMax: 12, hate: 2, armour: 2, status: 'active', wounds: 0 });
    expect(live.attacks[0]).toEqual({ name: 'Axe', rating: 3, damage: 5, injury: 18, specials: ['Pierce', 'Break Shield'], ranged: false });
    live.endurance = 0;
    expect(template.endurance).toBe(12); // untouched
  });
});

describe('a bestiary picture', () => {
  it('keeps the id of a picture, and drops a blank one', () => {
    const base = { id: 'x', name: 'Invented Gnawer', attacks: [] };
    expect(validateAdversaryTemplate({ ...base, picture: 'gnawer-art' }).picture).toBe('gnawer-art');
    expect('picture' in validateAdversaryTemplate({ ...base, picture: '  ' })).toBe(false);
  });
});
