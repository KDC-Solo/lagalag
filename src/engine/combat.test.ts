import { describe, expect, it } from 'vitest';
import {
  autoEngage,
  availableSpecials,
  beginFoeTurns,
  beginHeroTurns,
  bestAttack,
  combatDecided,
  createCombat,
  damageFoe,
  endRound,
  foeAttackModifiers,
  foeFace,
  foeFromTemplate,
  foeHitDamage,
  foePiercing,
  foeSpecials,
  heroAttackModifiers,
  heroAttackTn,
  heroParry,
  heroPiercing,
  heroTurnOrder,
  knockbackLoss,
  resolveHeroHit,
  stanceAllowed,
  updateHero,
  usableWeapons,
  weaponInjury,
  woundSeverity,
  type Foe,
} from './combat.ts';
import { createHero } from './hero.ts';
import type { AdversaryTemplate, Armour, Weapon } from './gear.ts';
import type { Hero } from './types.ts';

// Invented foes and gear; the rules are the core book's.
const orcT: AdversaryTemplate = {
  id: 'orc', name: 'Test Orc', attributeLevel: 4, endurance: 12, might: 1, hate: 3, parry: 1, armour: 2,
  attacks: [
    { name: 'Jagged Blade', rating: 3, damage: 4, injury: 16, special: '' },
    { name: 'Short Bow', rating: 2, damage: 3, injury: 14, special: 'Pierce' },
  ],
  fellAbilities: '', sourceReference: '',
};
const trollT: AdversaryTemplate = { ...orcT, id: 'troll', name: 'Test Troll', attributeLevel: 8, might: 2, endurance: 60, attacks: [{ name: 'Club', rating: 3, damage: 7, injury: 16, special: 'Break Shield, Seize' }] };
const sword: Weapon = { id: 'w', name: 'Sword', damage: 4, injury: '16', load: 2, proficiency: 'Swords', notes: '', sourceReference: '' };
const longSword: Weapon = { ...sword, id: 'ls', name: 'Long Sword', damage: 5, injury: '16 (1h)/18 (2h)', notes: 'Can be used 1 or 2-handed' };
const bow: Weapon = { ...sword, id: 'b', name: 'Bow', damage: 3, injury: '14', proficiency: 'Bows', notes: 'Ranged weapon. 2-handed' };
const spear: Weapon = { ...sword, id: 's', name: 'Spear', damage: 4, injury: '14 (1h)/16 (2h)', proficiency: 'Spears', notes: 'Can be 1 or 2-handed. Can be thrown' };
const shield: Armour = { id: 'sh', name: 'Shield', slot: 'shield', protection: 0, parry: 2, load: 4, type: 'Shield', minStandardOfLiving: '', protectionBonus: 0, notes: '', sourceReference: '' };

function hero(): Hero {
  const h = createHero({ name: 'Idis' });
  return { ...h, attributes: { strength: 5, heart: 4, wits: 4 }, parry: 14, weapons: [sword, bow, spear, longSword], armour: [shield] };
}

function fight(foes: Foe[], volleys = 0) {
  return createCombat({ name: 'Test', heroIds: ['h1'], foes, openingVolleys: volleys });
}

describe('stances and engagement (core p.95-97, Strider p.15)', () => {
  it('starts with volleys when there are any, else with choosing stances', () => {
    expect(fight([foeFromTemplate(orcT)], 2)).toMatchObject({ phase: 'volleys', step: 'heroes', volleysLeft: 2 });
    expect(fight([foeFromTemplate(orcT)])).toMatchObject({ phase: 'close', step: 'stances', round: 1 });
  });

  it('allows Skirmish only to a lone hero, and Rearward only with two companions up close', () => {
    const solo = fight([foeFromTemplate(orcT)]);
    expect(stanceAllowed(solo, 'h1', 'skirmish')).toBe(true);
    expect(stanceAllowed(solo, 'h1', 'rearward')).toBe(false);
    const three = createCombat({ name: 'T', heroIds: ['a', 'b', 'c'], foes: [foeFromTemplate(orcT)] });
    expect(stanceAllowed(three, 'c', 'rearward')).toBe(true);
    expect(stanceAllowed(three, 'c', 'skirmish')).toBe(false);
  });

  it('shares foes over close-combat heroes, one each first', () => {
    const c = autoEngage(createCombat({ name: 'T', heroIds: ['a', 'b'], foes: [foeFromTemplate(orcT), foeFromTemplate(orcT), foeFromTemplate(orcT)] }));
    expect(c.foes.map((f) => f.engaged)).toEqual(['a', 'b', 'a']);
  });

  it('lets heroes act in stance order, Forward first', () => {
    let c = createCombat({ name: 'T', heroIds: ['a', 'b'], foes: [foeFromTemplate(orcT)] });
    c = updateHero(updateHero(c, 'a', { stance: 'defensive' }), 'b', { stance: 'forward' });
    expect(heroTurnOrder(c).map((h) => h.heroId)).toEqual(['b', 'a']);
  });
});

describe('a hero attacks (core p.98-99)', () => {
  it('rolls against Strength TN plus the foe’s Parry', () => {
    expect(heroAttackTn(14, foeFromTemplate(orcT))).toBe(15);
  });

  it('gains a die Forward, loses one per foe engaging it Defensive, and one shooting on Skirmish', () => {
    let c = beginHeroTurns(updateHero(fight([foeFromTemplate(orcT), foeFromTemplate(orcT)]), 'h1', { stance: 'defensive' }));
    expect(heroAttackModifiers(c, c.heroes[0], false)).toEqual([{ dice: -2, why: 'Defensive stance, engaged by 2' }]);
    c = updateHero(c, 'h1', { stance: 'forward' });
    expect(heroAttackModifiers(c, c.heroes[0], false)[0].dice).toBe(1);
    c = updateHero(c, 'h1', { stance: 'skirmish' });
    expect(heroAttackModifiers(c, c.heroes[0], true)[0].dice).toBe(-1);
    // Escaping on Skirmish is rolled without the penalty.
    expect(heroAttackModifiers(c, c.heroes[0], true, true)).toEqual([]);
  });

  it('only lets ranged or thrown weapons be used in volleys and at range', () => {
    const c = fight([foeFromTemplate(orcT)], 1);
    expect(usableWeapons(c, hero(), c.heroes[0]).map((w) => w.name)).toEqual(['Bow', 'Spear']);
    const close = fight([foeFromTemplate(orcT)]);
    expect(usableWeapons(close, hero(), close.heroes[0]).map((w) => w.name)).toEqual(['Sword', 'Spear', 'Long Sword']);
  });

  it('pierces on 10 or a rune, 9 if Keen, and Pierce moves the die by weapon family', () => {
    expect(heroPiercing(10, 0, sword)).toBe(true);
    expect(heroPiercing('rune', 0, sword)).toBe(true);
    expect(heroPiercing(9, 0, sword)).toBe(false);
    expect(heroPiercing(9, 0, { ...sword, notes: 'Keen: Piercing Blow also on a 9' })).toBe(true);
    expect(resolveHeroHit(hero(), spear, false, 7, ['pierce']).piercing).toBe(true); // 7 + 3
    expect(resolveHeroHit(hero(), sword, false, 8, ['pierce']).piercing).toBe(false); // 8 + 1
  });

  it('adds Strength per Heavy Blow, +1 two-handed', () => {
    expect(resolveHeroHit(hero(), sword, false, 3, ['heavy']).damage).toBe(4 + 5);
    expect(resolveHeroHit(hero(), longSword, true, 3, ['heavy', 'heavy']).damage).toBe(5 + 2 * 6);
  });

  it('reads the grip for injury', () => {
    expect(weaponInjury(longSword, false)).toBe(16);
    expect(weaponInjury(longSword, true)).toBe(18);
  });

  it('offers Fend Off up close, Pierce for swords/bows/spears, and Shield Thrust if stronger', () => {
    const c = fight([foeFromTemplate(orcT)]);
    expect(availableSpecials(hero(), c.heroes[0], sword, c.foes[0], false)).toEqual(['heavy', 'fend', 'pierce', 'thrust']);
    expect(availableSpecials(hero(), c.heroes[0], bow, c.foes[0], true)).toEqual(['heavy', 'pierce']);
    const troll = foeFromTemplate(trollT);
    expect(availableSpecials(hero(), c.heroes[0], sword, troll, false)).not.toContain('thrust');
  });
});

describe('foes attack (core p.98-99, 143-144; Strider p.15)', () => {
  it('roll against the hero’s Parry, shield doubled against volleys', () => {
    const close = fight([foeFromTemplate(orcT)]);
    expect(heroParry(close, hero(), close.heroes[0])).toBe(16);
    const volley = fight([foeFromTemplate(orcT)], 1);
    expect(heroParry(volley, hero(), volley.heroes[0])).toBe(18);
  });

  it('use a ranged attack in volleys and on a skirmisher, the strongest otherwise', () => {
    const orc = foeFromTemplate(orcT);
    const volley = fight([orc], 1);
    expect(bestAttack(volley, orc, volley.heroes[0])?.name).toBe('Short Bow');
    const close = fight([orc]);
    expect(bestAttack(close, orc, close.heroes[0])?.name).toBe('Jagged Blade');
    const skirmish = updateHero(close, 'h1', { stance: 'skirmish' });
    expect(bestAttack(skirmish, orc, skirmish.heroes[0])?.name).toBe('Short Bow');
  });

  it('lose a die in melee against Defensive or Skirmish, gain one against Forward', () => {
    const orc = foeFromTemplate(orcT);
    const blade = orc.attacks[0];
    const c = fight([orc]);
    expect(foeAttackModifiers(updateHero(c, 'h1', { stance: 'forward' }), orc, { ...c.heroes[0], stance: 'forward' }, blade)[0].dice).toBe(1);
    expect(foeAttackModifiers(c, orc, { ...c.heroes[0], stance: 'skirmish' }, blade)[0].dice).toBe(-1);
    expect(foeAttackModifiers(c, orc, { ...c.heroes[0], stance: 'skirmish' }, orc.attacks[1])).toEqual([]);
  });

  it('read the Feat die the Enemy’s way, and pierce on 10 or their best icon', () => {
    const c = fight([foeFromTemplate(orcT)]);
    expect(foeFace(c, 'eye')).toBe('rune');
    expect(foePiercing(foeFace(c, 'eye'), false)).toBe(true);
    expect(foePiercing(8, true)).toBe(true);
    expect(foePiercing(7, true)).toBe(false);
  });

  it('spend icons on Heavy Blow unless the attack lists its own (Strider p.15)', () => {
    const orc = foeFromTemplate(orcT);
    expect(foeSpecials(orc.attacks[0], 2)).toEqual(['Heavy Blow', 'Heavy Blow']);
    expect(foeSpecials(foeFromTemplate(trollT).attacks[0], 3)).toEqual(['Break Shield', 'Seize', 'Break Shield']);
    expect(foeHitDamage(orc, orc.attacks[0], ['Heavy Blow'])).toBe(4 + 4);
  });

  it('attack as many times as their Might', () => {
    const c = beginFoeTurns(beginHeroTurns(fight([foeFromTemplate(trollT), foeFromTemplate(orcT)])));
    expect(c.foeQueue).toHaveLength(3);
  });
});

describe('harm and the end of a fight', () => {
  it('halves for Knockback, rounding up', () => {
    expect(knockbackLoss(7)).toBe(4);
  });

  it('reads Wound severity from the Feat die (core p.101)', () => {
    expect(woundSeverity('rune')).toEqual({ kind: 'moderate' });
    expect(woundSeverity(6)).toEqual({ kind: 'severe', days: 6 });
    expect(woundSeverity('eye')).toEqual({ kind: 'grievous' });
  });

  it('fells a foe at zero Endurance or after Wounds equal to its Might', () => {
    let c = fight([foeFromTemplate(trollT)]);
    c = damageFoe(c, c.foes[0].id, 10, true);
    expect(c.foes[0].status).toBe('active');
    c = damageFoe(c, c.foes[0].id, 0, true);
    expect(c.foes[0].status).toBe('defeated');
    expect(combatDecided(c)).toBe('won');
  });

  it('clears what lasts a round, and moves from volleys to close combat', () => {
    let c = fight([foeFromTemplate(orcT)], 1);
    c = updateHero(c, 'h1', { parryBonus: 2, knockbackUsed: true });
    c = endRound(c);
    expect(c).toMatchObject({ phase: 'close', step: 'stances', round: 1 });
    expect(c.heroes[0]).toMatchObject({ parryBonus: 0, knockbackUsed: false });
  });
});

describe('a foe picture', () => {
  it('comes with the foe from its bestiary entry, and only when there is one', () => {
    expect(foeFromTemplate({ ...orcT, picture: 'invented-art' }).picture).toBe('invented-art');
    expect('picture' in foeFromTemplate(orcT)).toBe(false);
  });
});
