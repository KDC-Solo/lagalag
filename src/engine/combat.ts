// Battle, as the core rules run it (core p.94-103, adversaries p.142-144)
// with Strider Mode's solo additions (p.15). The app does the bookkeeping —
// Target Numbers, dice, damage, Piercing Blows, Protection rolls, wounds,
// the foes' side of the fight — and the player makes the choices.
//
// Pure functions over plain data: dice are rolled by callers (dice.ts),
// so every rule here is testable with fixed faces.

import type { FeatDieFace } from './dice.ts';
import type { AdversaryTemplate, Weapon } from './gear.ts';
import { shieldParry } from './gear.ts';
import type { Hero } from './types.ts';

// ── Stances (core p.95-96, Strider Mode p.15) ─────────────────────────

export type CombatStance = 'forward' | 'open' | 'defensive' | 'rearward' | 'skirmish';

export const STANCE_ORDER: readonly CombatStance[] = ['forward', 'open', 'defensive', 'rearward', 'skirmish'];

export interface StanceInfo {
  label: string;
  close: boolean;
  /** One plain sentence for a player meeting stances for the first time. */
  teach: string;
  task: CombatTask;
}

export type CombatTask = 'intimidate' | 'rally' | 'protect' | 'prepare' | 'gain-ground';

export const STANCES: Record<CombatStance, StanceInfo> = {
  forward: { label: 'Forward', close: true, task: 'intimidate', teach: 'All-out attack: your attacks gain a die, and so do close attacks against you.' },
  open: { label: 'Open', close: true, task: 'rally', teach: 'Balanced: no advantage, no disadvantage.' },
  defensive: { label: 'Defensive', close: true, task: 'protect', teach: 'Guarded: close attacks against you lose a die, but you lose a die for each foe engaging you.' },
  rearward: { label: 'Rearward', close: false, task: 'prepare', teach: 'Shoot from behind your companions: ranged weapons only, and only ranged attacks reach you. Needs two companions fighting up close.' },
  skirmish: { label: 'Skirmish', close: false, task: 'gain-ground', teach: 'Fight on the move, alone with a bow: you lose a die shooting, melee attacks against you lose a die, and a successful shot can be spent escaping.' },
};

export const TASKS: Record<CombatTask, { label: string; skills: string[]; teach: string }> = {
  intimidate: { label: 'Intimidate Foe', skills: ['Awe'], teach: 'Shake their nerve: on a success foes with Might 1 are Weary this round; with a six, Might 2 too; two sixes, every foe.' },
  rally: { label: 'Rally Comrades', skills: ['Enhearten'], teach: 'Heroes in Forward gain a die on attacks next round; a six adds Open; two sixes, every close stance.' },
  protect: { label: 'Protect Companion', skills: ['Athletics'], teach: 'Shield a companion: the next attack on them loses a die, plus one per six.' },
  prepare: { label: 'Prepare Shot', skills: ['Scan'], teach: 'Take aim: your next ranged attack gains a die, plus one per six.' },
  'gain-ground': { label: 'Gain Ground', skills: ['Athletics', 'Scan'], teach: 'Find a better position: your next ranged attack gains a die, plus one per six (they can be spent escaping).' },
};

// ── Data ───────────────────────────────────────────────────────────────

export interface FoeAttack {
  name: string;
  rating: number;
  damage: number;
  injury: number;
  /** Special damage this attack may use (Pierce, Break Shield, Seize…). */
  specials: string[];
  ranged: boolean;
}

export type FoeStatus = 'active' | 'defeated' | 'fled';

export interface Foe {
  id: string;
  name: string;
  attributeLevel: number;
  might: number;
  enduranceMax: number;
  endurance: number;
  hateMax: number;
  hate: number;
  parry: number;
  armour: number;
  attacks: FoeAttack[];
  fellAbilities: string;
  /** Its picture's id, from the bestiary entry it was made from. */
  picture?: string;
  wounds: number;
  status: FoeStatus;
  /** Which hero it is engaged with this round; null = standing back. */
  engaged: string | null;
  /** Hate/Resolve spent this round (capped at Might, core p.143). */
  hateSpent: number;
  /** Dice lost this round (pushed back by a Shield Thrust). */
  penalty: number;
  /** Made Weary this round (Intimidate Foe). */
  shaken: boolean;
}

export interface CombatHero {
  heroId: string;
  stance: CombatStance;
  /** Main actions taken this round. */
  actions: number;
  /** Knocked back: the next main action goes on recovering. */
  knockedBack: boolean;
  /** Knockback already chosen this round (once per round). */
  knockbackUsed: boolean;
  /** Fend Off: extra Parry this round. */
  parryBonus: number;
  /** Bonus dice for the next attack (Rally/Prepare/Gain Ground). */
  nextAttackDice: number;
  /** Only for the next ranged attack (Prepare Shot, Gain Ground). */
  nextAttackRangedOnly: boolean;
  /** Dice the next attack against them loses (Protect Companion). */
  protectedDice: number;
  /** Shield smashed this fight (Break Shield). */
  shieldBroken: boolean;
  /** A Moderate Injury heals when the fight ends (core p.101). */
  moderateWound: boolean;
  out: 'fighting' | 'unconscious' | 'dying' | 'escaped';
}

export type CombatPhase = 'volleys' | 'close';
export type CombatStep = 'stances' | 'heroes' | 'foes';

export interface QueuedFoeAttack {
  foeId: string;
  heroId: string;
}

export interface Combat {
  id: string;
  name: string;
  createdAt: string;
  status: 'in-progress' | 'ended';
  outcome: string;
  phase: CombatPhase;
  /** Opening volleys still to come (the first is in progress when > 0). */
  volleysLeft: number;
  round: number;
  step: CombatStep;
  heroIndex: number;
  heroes: CombatHero[];
  foes: Foe[];
  foeQueue: QueuedFoeAttack[];
  /** Read the Feat die the Enemy's way for foes (core p.144 option):
   * the Eye is their best result, the rune their worst. */
  flipFoeFeat: boolean;
}

// ── Creating a fight ───────────────────────────────────────────────────

const RANGED = /\b(bow|arrow|shot|sling|javelin|throw|thrown|dart|stone)/i;

export function foeFromTemplate(t: AdversaryTemplate): Foe {
  return {
    id: crypto.randomUUID(),
    name: t.name,
    attributeLevel: t.attributeLevel,
    might: Math.max(1, t.might || 1),
    enduranceMax: t.endurance,
    endurance: t.endurance,
    hateMax: t.hate,
    hate: t.hate,
    parry: t.parry,
    armour: t.armour,
    attacks: t.attacks.map((a) => ({
      name: a.name,
      rating: a.rating,
      damage: a.damage,
      injury: a.injury,
      specials: a.special
        .split(/[,;]/)
        .map((x) => x.trim())
        .filter(Boolean),
      ranged: RANGED.test(a.name),
    })),
    fellAbilities: t.fellAbilities,
    ...(t.picture ? { picture: t.picture } : {}),
    wounds: 0,
    status: 'active',
    engaged: null,
    hateSpent: 0,
    penalty: 0,
    shaken: false,
  };
}

export function createCombat(input: { name: string; heroIds: string[]; foes: Foe[]; openingVolleys?: number }): Combat {
  const volleys = Math.max(0, input.openingVolleys ?? 0);
  return {
    id: crypto.randomUUID(),
    name: input.name,
    createdAt: new Date().toISOString(),
    status: 'in-progress',
    outcome: '',
    phase: volleys > 0 ? 'volleys' : 'close',
    volleysLeft: volleys,
    round: volleys > 0 ? 0 : 1,
    step: volleys > 0 ? 'heroes' : 'stances',
    heroIndex: 0,
    heroes: input.heroIds.map((heroId) => ({
      heroId,
      stance: 'open',
      actions: 0,
      knockedBack: false,
      knockbackUsed: false,
      parryBonus: 0,
      nextAttackDice: 0,
      nextAttackRangedOnly: false,
      protectedDice: 0,
      shieldBroken: false,
      moderateWound: false,
      out: 'fighting',
    })),
    foes: input.foes,
    foeQueue: [],
    flipFoeFeat: true,
  };
}

// ── Helpers ────────────────────────────────────────────────────────────

export function activeFoes(c: Combat): Foe[] {
  return c.foes.filter((f) => f.status === 'active');
}

export function fightingHeroes(c: Combat): CombatHero[] {
  return c.heroes.filter((h) => h.out === 'fighting');
}

export function isRangedWeapon(w: Weapon): boolean {
  return w.proficiency.toLowerCase() === 'bows' || /thrown/i.test(w.notes);
}

/** Can be thrown as well as wielded (spears): usable in volleys too. */
export function isThrowable(w: Weapon): boolean {
  return /thrown/i.test(w.notes);
}

export function gripChoice(w: Weapon): boolean {
  return /1 or 2/i.test(w.notes);
}

export function isTwoHanded(w: Weapon, twoHandedGrip: boolean): boolean {
  if (gripChoice(w)) return twoHandedGrip;
  return /2-handed/i.test(w.notes);
}

/** "16 (1h)/18 (2h)": the grip decides the rating. */
export function weaponInjury(w: Weapon, twoHandedGrip: boolean): number {
  const nums = (w.injury.match(/\b\d+\b/g) ?? []).map(Number);
  if (nums.length === 0) return 0;
  return twoHandedGrip && nums.length > 1 ? nums[1] : nums[0];
}

/** Which weapons a hero can use in their stance this phase. */
export function usableWeapons(c: Combat, hero: Hero, ch: CombatHero): Weapon[] {
  const all = hero.weapons ?? [];
  if (c.phase === 'volleys') return all.filter((w) => isRangedWeapon(w) || isThrowable(w));
  if (!STANCES[ch.stance].close) return all.filter((w) => isRangedWeapon(w) || isThrowable(w));
  return all.filter((w) => !(w.proficiency.toLowerCase() === 'bows'));
}

/** Rearward needs the foes to be no more than twice the heroes, and two
 * companions in close combat for each hero shooting from behind (p.96).
 * Skirmish is Strider Mode's stance for a lone hero. */
export function stanceAllowed(c: Combat, heroId: string, stance: CombatStance): boolean {
  if (stance === 'skirmish') return c.heroes.length === 1;
  if (stance !== 'rearward') return true;
  const heroes = c.heroes.filter((h) => h.out === 'fighting');
  if (activeFoes(c).length > heroes.length * 2) return false;
  const rearward = heroes.filter((h) => h.heroId !== heroId && h.stance === 'rearward').length + 1;
  const close = heroes.filter((h) => h.heroId !== heroId && STANCES[h.stance].close).length;
  return close >= rearward * 2;
}

/** Share foes out over the heroes fighting up close (p.96-97): one each
 * first, the rest doubling up; heroes at range are only reached by
 * foes that stand back to shoot. */
export function autoEngage(c: Combat): Combat {
  const close = c.heroes.filter((h) => h.out === 'fighting' && STANCES[h.stance].close).map((h) => h.heroId);
  const ranged = c.heroes.filter((h) => h.out === 'fighting' && !STANCES[h.stance].close).map((h) => h.heroId);
  let i = 0;
  const foes = c.foes.map((f) => {
    if (f.status !== 'active') return { ...f, engaged: null };
    if (close.length > 0) return { ...f, engaged: close[i++ % close.length] };
    // A lone skirmisher is still the target, at range (Strider p.15).
    if (ranged.length > 0) return { ...f, engaged: ranged[i++ % ranged.length] };
    return { ...f, engaged: null };
  });
  return { ...c, foes };
}

export function engagingCount(c: Combat, heroId: string): number {
  return activeFoes(c).filter((f) => f.engaged === heroId).length;
}

// ── A hero's attack (core p.98-99) ─────────────────────────────────────

/** Strength TN (with any Virtue's modifier) plus the target's Parry. */
export function heroAttackTn(strengthTn: number, foe: Foe): number {
  return strengthTn + foe.parry;
}

export interface DiceNote {
  dice: number;
  why: string;
}

/** Every reason the hero's attack gains or loses dice, in words. */
export function heroAttackModifiers(c: Combat, ch: CombatHero, ranged: boolean, escaping = false): DiceNote[] {
  const notes: DiceNote[] = [];
  if (c.phase === 'close') {
    if (ch.stance === 'forward') notes.push({ dice: 1, why: 'Forward stance' });
    if (ch.stance === 'defensive') {
      const n = engagingCount(c, ch.heroId);
      if (n > 0) notes.push({ dice: -n, why: `Defensive stance, engaged by ${n}` });
    }
    if (ch.stance === 'skirmish' && ranged && !escaping) notes.push({ dice: -1, why: 'Skirmish stance' });
  }
  if (ch.nextAttackDice > 0 && (!ch.nextAttackRangedOnly || ranged)) {
    notes.push({ dice: ch.nextAttackDice, why: 'Bonus from your last combat task' });
  }
  return notes;
}

export type SpecialDamage = 'heavy' | 'fend' | 'pierce' | 'thrust';

export const SPECIAL_LABEL: Record<SpecialDamage, { label: string; teach: string }> = {
  heavy: { label: 'Heavy Blow', teach: 'More damage: your Strength, +1 with a two-handed weapon.' },
  fend: { label: 'Fend Off', teach: 'Better guard this round: Parry +1 (Axes), +2 (Swords), +3 (Spears).' },
  pierce: { label: 'Pierce', teach: 'Find a gap: Feat die +1 (Swords), +2 (Bows), +3 (Spears), up to 10, for a Piercing Blow.' },
  thrust: { label: 'Shield Thrust', teach: 'Push them back: they lose a die for the rest of the round.' },
};

function family(w: Weapon): string {
  const p = w.proficiency.toLowerCase();
  if (p === 'brawling' && /dagger/i.test(w.name)) return 'swords';
  return p;
}

/** Which Special Damage results this weapon (and shield) can buy (p.99). */
export function availableSpecials(hero: Hero, ch: CombatHero, w: Weapon, foe: Foe, ranged: boolean): SpecialDamage[] {
  const out: SpecialDamage[] = ['heavy'];
  const fam = family(w);
  if (!ranged) out.push('fend');
  if (['swords', 'bows', 'spears'].includes(fam)) out.push('pierce');
  const hasShield = !ch.shieldBroken && shieldParry(hero.armour ?? []) > 0;
  if (hasShield && !ranged && hero.attributes.strength > foe.attributeLevel) out.push('thrust');
  return out;
}

export function fendOffParry(w: Weapon): number {
  const fam = family(w);
  if (fam === 'spears') return 3;
  if (fam === 'swords') return 2;
  return 1;
}

export function pierceBonus(w: Weapon): number {
  const fam = family(w);
  if (fam === 'spears') return 3;
  if (fam === 'bows') return 2;
  return 1;
}

/** A Piercing Blow on 10 or a rune (9 with a Keen weapon), core p.99. */
export function heroPiercing(face: FeatDieFace, pierce: number, w: Weapon): boolean {
  if (face === 'rune') return true;
  if (face === 'eye') return false;
  if (w.proficiency.toLowerCase() === 'brawling' && w.name.toLowerCase() === 'unarmed') return false;
  const threshold = /keen/i.test(w.notes) || /\(keen\)/i.test(w.name) ? 9 : 10;
  return Math.min(10, face + pierce) >= threshold;
}

export interface HeroHit {
  damage: number;
  piercing: boolean;
  parryBonus: number;
  thrust: boolean;
}

/** What a successful hit does once its Success icons are spent. */
export function resolveHeroHit(hero: Hero, w: Weapon, twoHandedGrip: boolean, face: FeatDieFace, spent: SpecialDamage[]): HeroHit {
  const heavies = spent.filter((s) => s === 'heavy').length;
  const pierces = spent.filter((s) => s === 'pierce').length;
  const heavyEach = hero.attributes.strength + (isTwoHanded(w, twoHandedGrip) ? 1 : 0);
  return {
    damage: w.damage + heavies * heavyEach,
    piercing: heroPiercing(face, pierces * pierceBonus(w), w),
    parryBonus: spent.filter((s) => s === 'fend').length * fendOffParry(w),
    thrust: spent.includes('thrust'),
  };
}

// ── A foe's attack (core p.98-99, 143-144; Strider p.15) ──────────────

/** The hero's Parry: Wits-based Parry, shield (doubled against opening
 * volleys, p.94), Fend Off this round. */
export function heroParry(c: Combat, hero: Hero, ch: CombatHero): number {
  const shield = ch.shieldBroken ? 0 : shieldParry(hero.armour ?? []);
  const base = hero.parry ?? assumedParry(hero);
  return base + (c.phase === 'volleys' ? shield * 2 : shield) + ch.parryBonus;
}

/** Every reason a foe's attack on this hero gains or loses dice. */
export function foeAttackModifiers(c: Combat, foe: Foe, ch: CombatHero, attack: FoeAttack): DiceNote[] {
  const notes: DiceNote[] = [];
  if (c.phase === 'close') {
    if (!attack.ranged && ch.stance === 'forward') notes.push({ dice: 1, why: 'you fight Forward' });
    if (!attack.ranged && ch.stance === 'defensive') notes.push({ dice: -1, why: 'you fight Defensive' });
    if (!attack.ranged && ch.stance === 'skirmish') notes.push({ dice: -1, why: 'you skirmish on the move' });
  }
  if (ch.protectedDice > 0) notes.push({ dice: -ch.protectedDice, why: 'a companion protects you' });
  if (foe.penalty > 0) notes.push({ dice: -foe.penalty, why: 'pushed back by your shield' });
  return notes;
}

/** Which of the foe's attacks suits the moment (Strider p.15): only ranged
 * ones reach a hero at range or in a volley; otherwise the strongest. */
export function bestAttack(c: Combat, foe: Foe, ch: CombatHero): FoeAttack | null {
  const needRanged = c.phase === 'volleys' || ch.stance === 'rearward';
  const usable = foe.attacks.filter((a) => (needRanged ? a.ranged : true));
  if (usable.length === 0) return null;
  // A skirmisher is better shot at than chased (melee loses a die).
  const preferRanged = ch.stance === 'skirmish' && usable.some((a) => a.ranged);
  const pool = preferRanged ? usable.filter((a) => a.ranged) : usable;
  return [...pool].sort((a, b) => b.rating - a.rating || b.damage - a.damage)[0];
}

/** The Feat die as the Enemy reads it, when that option is on. */
export function foeFace(c: Combat, face: FeatDieFace): FeatDieFace {
  if (!c.flipFoeFeat) return face;
  if (face === 'eye') return 'rune';
  if (face === 'rune') return 'eye';
  return face;
}

/** Piercing on 10 or their best icon; Pierce adds 2 (p.144). */
export function foePiercing(face: FeatDieFace, pierce: boolean): boolean {
  if (face === 'rune') return true;
  if (face === 'eye') return false;
  return Math.min(10, face + (pierce ? 2 : 0)) >= 10;
}

/** Strider p.15: spend Success icons on Heavy Blow unless the attack lists
 * its own special damage — then on those, one per icon in order. */
export function foeSpecials(attack: FoeAttack, icons: number): string[] {
  if (icons <= 0) return [];
  const own = attack.specials;
  return Array.from({ length: icons }, (_, i) => (own.length > 0 ? own[i % own.length] : 'Heavy Blow'));
}

export function foeHitDamage(foe: Foe, attack: FoeAttack, specials: string[]): number {
  return attack.damage + specials.filter((s) => /heavy/i.test(s)).length * foe.attributeLevel;
}

// ── Wounds (core p.101) ────────────────────────────────────────────────

export type WoundSeverity =
  | { kind: 'moderate' }
  | { kind: 'severe'; days: number }
  | { kind: 'grievous' };

/** First Wound: a Feat die says how bad (rune moderate, number days, Eye dying). */
export function woundSeverity(face: FeatDieFace): WoundSeverity {
  if (face === 'rune') return { kind: 'moderate' };
  if (face === 'eye') return { kind: 'grievous' };
  return { kind: 'severe', days: face };
}

/** A foe is slain at zero Endurance or after Wounds equal to its Might (p.143). */
export function foeFalls(foe: Foe): boolean {
  return foe.endurance <= 0 || foe.wounds >= foe.might;
}

export function damageFoe(c: Combat, foeId: string, amount: number, wound: boolean): Combat {
  return {
    ...c,
    foes: c.foes.map((f) => {
      if (f.id !== foeId) return f;
      const next = { ...f, endurance: Math.max(0, f.endurance - amount), wounds: f.wounds + (wound ? 1 : 0) };
      return foeFalls(next) ? { ...next, status: 'defeated' as const } : next;
    }),
  };
}

export function updateFoe(c: Combat, foeId: string, patch: Partial<Foe>): Combat {
  return { ...c, foes: c.foes.map((f) => (f.id === foeId ? { ...f, ...patch } : f)) };
}

export function updateHero(c: Combat, heroId: string, patch: Partial<CombatHero>): Combat {
  return { ...c, heroes: c.heroes.map((h) => (h.heroId === heroId ? { ...h, ...patch } : h)) };
}

/** Halving for Knockback (round up, p.99). */
export function knockbackLoss(loss: number): number {
  return Math.ceil(loss / 2);
}

// ── The round (core p.95-97) ───────────────────────────────────────────

/** Heroes act in stance order, Forward first (p.97). */
export function heroTurnOrder(c: Combat): CombatHero[] {
  return [...fightingHeroes(c)].sort((a, b) => STANCE_ORDER.indexOf(a.stance) - STANCE_ORDER.indexOf(b.stance));
}

export function currentHero(c: Combat): CombatHero | null {
  if (c.step !== 'heroes') return null;
  return heroTurnOrder(c)[c.heroIndex] ?? null;
}

/** Stances chosen: engage and let the Company act. */
export function beginHeroTurns(c: Combat): Combat {
  return { ...autoEngage(c), step: 'heroes', heroIndex: 0 };
}

export function nextHero(c: Combat): Combat {
  const order = heroTurnOrder(c);
  if (c.heroIndex + 1 < order.length) return { ...c, heroIndex: c.heroIndex + 1 };
  return beginFoeTurns(c);
}

/** Each foe attacks up to its Might times (p.143) — in a volley, only
 * those with ranged attacks; heroes at range only by ranged attacks. */
export function beginFoeTurns(c: Combat): Combat {
  const targets = fightingHeroes(c).filter((h) => h.out === 'fighting');
  const queue: QueuedFoeAttack[] = [];
  if (targets.length > 0) {
    // Order by the stance of the hero they attack, Forward first (p.98).
    const foes = [...activeFoes(c)].sort((a, b) => {
      const sa = c.heroes.find((h) => h.heroId === a.engaged)?.stance ?? 'skirmish';
      const sb = c.heroes.find((h) => h.heroId === b.engaged)?.stance ?? 'skirmish';
      return STANCE_ORDER.indexOf(sa) - STANCE_ORDER.indexOf(sb);
    });
    for (const f of foes) {
      const target = c.heroes.find((h) => h.heroId === f.engaged && h.out === 'fighting') ?? targets[0];
      if (!bestAttack(c, f, target)) continue;
      for (let i = 0; i < f.might; i++) queue.push({ foeId: f.id, heroId: target.heroId });
    }
  }
  return { ...c, step: 'foes', foeQueue: queue };
}

/** The foes have acted: the next volley, or the next round of close
 * combat. Everything that lasted "this round" ends here. */
export function endRound(c: Combat): Combat {
  const reset = {
    ...c,
    foeQueue: [],
    heroIndex: 0,
    heroes: c.heroes.map((h) => ({
      ...h,
      actions: 0,
      knockbackUsed: false,
      parryBonus: 0,
      protectedDice: 0,
    })),
    foes: c.foes.map((f) => ({ ...f, hateSpent: 0, penalty: 0, shaken: false })),
  };
  if (c.phase === 'volleys' && c.volleysLeft > 1) {
    return { ...reset, volleysLeft: c.volleysLeft - 1, round: 0, step: 'heroes' };
  }
  return { ...reset, phase: 'close', volleysLeft: 0, round: c.round + 1, step: 'stances' };
}

export function endCombat(c: Combat, outcome: string): Combat {
  return { ...c, status: 'ended', outcome };
}

/** Over by itself when every foe is down or gone, or no hero still stands. */
export function combatDecided(c: Combat): 'won' | 'lost' | 'escaped' | null {
  if (activeFoes(c).length === 0) return 'won';
  if (c.heroes.every((h) => h.out === 'escaped')) return 'escaped';
  if (c.heroes.every((h) => h.out !== 'fighting')) return 'lost';
  return null;
}

export function describePosition(c: Combat): string {
  if (c.status === 'ended') return 'Over';
  if (c.phase === 'volleys') return `Opening volley (${c.volleysLeft} left)`;
  return `Round ${c.round}`;
}

/** Main actions a hero gets each round: one, plus any a variant grants
 * (the Elf-lord's extra action, Realms of the Three Rings p.132). */
export function mainActionsAllowed(hero: Hero): number {
  return 1 + (hero.variant?.effects.extraMainActions ?? 0);
}

/** A hero with no Parry recorded (entered by hand): Wits + 12, the most
 * common culture base, so a fight still works. The card says so. */
export function assumedParry(hero: Hero): number {
  return hero.attributes.wits + 12;
}
