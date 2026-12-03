import { useState } from 'react';
import { DiceGroup, FeatChip, SuccessChip } from './DieChips.tsx';
import { changeResource, recordCombatEvent, recordSkillRoll, setResource, spendHopeIfUsed } from '../engine/actions.ts';
import {
  activeFoes,
  availableSpecials,
  beginHeroTurns,
  bestAttack,
  combatDecided,
  createCombat,
  currentHero,
  damageFoe,
  describePosition,
  endCombat,
  endRound,
  foeAttackModifiers,
  foeFace,
  foeFromTemplate,
  foeHitDamage,
  foePiercing,
  foeSpecials,
  gripChoice,
  heroAttackModifiers,
  heroAttackTn,
  heroParry,
  isRangedWeapon,
  isThrowable,
  knockbackLoss,
  mainActionsAllowed,
  nextHero,
  resolveHeroHit,
  SPECIAL_LABEL,
  STANCE_ORDER,
  STANCES,
  stanceAllowed,
  TASKS,
  updateFoe,
  updateHero,
  usableWeapons,
  weaponInjury,
  woundSeverity,
  type Combat,
  type CombatHero,
  type CombatStance,
  type DiceNote,
  type Foe,
  type FoeAttack,
  type SpecialDamage,
} from '../engine/combat.ts';
import { resolveSkillRoll, rollFeatDie, rollSuccessDie, targetNumber, type SkillRollResult } from '../engine/dice.ts';
import type { DicePack } from '../engine/dicePack.ts';
import { protectionRollBonus, totalProtection, type AdversaryTemplate, type Weapon } from '../engine/gear.ts';
import { deriveHeroStates } from '../engine/hero.ts';
import { adjustResourceChange, heroEffects, repeatWoundOutcome } from '../engine/variantRules.ts';
import type { Chronicle, Hero, LogEntry } from '../engine/types.ts';
import { RollPanel } from './RollPanel.tsx';
import { BookPicture } from './BookPicture.tsx';
import { culturePicture, type Culture } from '../engine/culture.ts';
import type { WorldMap } from '../engine/worldMap.ts';

export interface BattleApply {
  chronicle: Chronicle;
  combat: Combat;
  entries: LogEntry[];
}

interface Props {
  chronicle: Chronicle;
  combat: Combat | null;
  bestiary: AdversaryTemplate[];
  /** This fight's chronicle entries, newest last. */
  log: LogEntry[];
  dicePack: DicePack | null;
  onBegin: (combat: Combat) => void;
  onApply: (params: BattleApply) => void;
  onDismiss: () => void;
  /** The place the fight broke out in, to go back to once it's over. */
  returnTo?: string | null;
  /** Opens the Places tab, where a landmark's fight is started. */
  onOpenPlaces?: () => void;
  /** Pictures from the player's packs; a foe shows the one its entry names. */
  pictures?: WorldMap[];
  /** The culture library, for a hero's picture of their folk. */
  cultures?: Culture[];
  /** Opens a practice fight with a coach, for learning how fights work. */
  onPractice?: () => void;
}

/**
 * A battle as the core rules run it, with Strider Mode's solo stance. The
 * app works out every Target Number, die, hit and wound; the player makes
 * the choices — and, playing alone, decides for the foes where the book
 * says the Loremaster would (Strider Mode p.15).
 */
export function Battle({ chronicle, combat, bestiary, log, dicePack, onBegin, onApply, onDismiss, onOpenPlaces, returnTo, pictures = [], cultures = [], onPractice }: Props) {
  if (!combat) return <BattleSetup chronicle={chronicle} bestiary={bestiary} onBegin={onBegin} onOpenPlaces={onOpenPlaces} onPractice={onPractice} />;

  const heroOf = (id: string) => chronicle.company.find((h) => h.id === id);
  const decided = combat.status === 'in-progress' ? combatDecided(combat) : null;

  const apply = (next: Combat, entries: LogEntry[], nextChronicle: Chronicle = chronicle) =>
    onApply({ chronicle: nextChronicle, combat: next, entries });

  function finish(outcome: string) {
    // A Moderate Injury mends when the fight is over (core p.101).
    let ch = chronicle;
    const entries: LogEntry[] = [];
    for (const h of combat!.heroes) {
      if (h.moderateWound) {
        ch = { ...ch, company: ch.company.map((x) => (x.id === h.heroId ? { ...x, wounded: false } : x)) };
        entries.push(recordCombatEvent(combat!.id, h.heroId, `${heroOf(h.heroId)?.name}'s injury was only moderate: it mends now the fight is over.`));
      }
    }
    entries.push(recordCombatEvent(combat!.id, null, `The fight ends: ${outcome}.`));
    apply(endCombat(combat!, outcome), entries, ch);
  }

  return (
    <section className="battle">
      <header className="battle-head">
        <p className="place-meta">Battle · {describePosition(combat)}</p>
        <h2>{combat.name}</h2>
        {onPractice && (
          <button className="ghost practice-link" onClick={onPractice}>
            New to fights? Practise with a coach
          </button>
        )}
      </header>

      <div className="battlefield">
        <div className="battle-side">
          {combat.heroes.map((ch) => {
            const hero = heroOf(ch.heroId);
            return hero ? <HeroCard key={ch.heroId} combat={combat} ch={ch} hero={hero} picture={culturePicture(hero.culture, cultures, pictures)} /> : null;
          })}
        </div>
        <div className="battle-vs" aria-hidden="true">
          <span>against</span>
        </div>
        <div className="battle-side">
          {combat.foes.map((f) => (
            <FoeCard key={f.id} combat={combat} foe={f} heroOf={heroOf} picture={pictures.find((p) => p.id === f.picture)} />
          ))}
        </div>
      </div>

      {combat.status === 'ended' ? (
        <div className="battle-panel">
          <p className="visit-narration">The fight is over: {combat.outcome}.</p>
          {returnTo && <p className="make-teach">The story goes on in {returnTo}.</p>}
          <button className="primary" onClick={onDismiss}>
            {returnTo ? `Back to ${returnTo}` : 'Done'}
          </button>
        </div>
      ) : decided ? (
        <div className="battle-panel">
          <p className="visit-narration">
            {decided === 'won'
              ? 'No foe is left standing.'
              : decided === 'escaped'
                ? 'You have got away.'
                : 'No one in the Company is still on their feet.'}
          </p>
          <button className="primary" onClick={() => finish(decided === 'won' ? 'victory' : decided === 'escaped' ? 'escaped' : 'the Company has fallen')}>
            End the fight
          </button>
        </div>
      ) : combat.step === 'stances' ? (
        <StanceChoice combat={combat} heroOf={heroOf} apply={apply} />
      ) : combat.step === 'heroes' ? (
        <HeroTurn key={`${combat.round}-${combat.volleysLeft}-${combat.heroIndex}-${currentHero(combat)?.actions}`} chronicle={chronicle} combat={combat} dicePack={dicePack} apply={apply} />
      ) : (
        <FoeTurn key={`${combat.round}-${combat.volleysLeft}-${combat.foeQueue.length}`} chronicle={chronicle} combat={combat} dicePack={dicePack} apply={apply} />
      )}

      {combat.status === 'in-progress' && (
        <details className="make-more battle-end">
          <summary>End the fight another way</summary>
          <p className="make-hint-plain">
            The foes surrender or flee, someone parleys, the ground gives way: when the story ends the fight, say how.
          </p>
          <EndForm onEnd={finish} />
        </details>
      )}

      {log.length > 0 && (
        <section className="battle-log" aria-label="What has happened">
          <h3>The fight so far</h3>
          <ol>
            {log
              .filter((e) => e.prose)
              .slice(-10)
              .reverse()
              .map((e) => (
                <li key={e.id}>{e.prose}</li>
              ))}
          </ol>
        </section>
      )}
    </section>
  );
}

// ── Cards ─────────────────────────────────────────────────────────────

function Bar({ value, max, tone, mark }: { value: number; max: number; tone: 'endurance' | 'hope' | 'foe'; mark?: number }) {
  const scale = Math.max(1, max, value);
  return (
    <div className={`pool-track bar-${tone}`} role="presentation">
      <div className="pool-fill" style={{ width: `${(value / scale) * 100}%` }} />
      {mark ? <div className="pool-mark" style={{ left: `${Math.min(100, (mark / scale) * 100)}%` }} /> : null}
    </div>
  );
}

function HeroCard({ combat, ch, hero, picture }: { combat: Combat; ch: CombatHero; hero: Hero; picture?: WorldMap }) {
  const states = deriveHeroStates(hero);
  const flags = [
    ch.out === 'unconscious' && 'Unconscious',
    ch.out === 'dying' && 'Dying',
    ch.out === 'escaped' && 'Escaped',
    states.weary && 'Weary',
    states.miserable && 'Miserable',
    hero.wounded && 'Wounded',
    ch.knockedBack && 'Knocked back',
    ch.shieldBroken && 'Shield broken',
  ].filter(Boolean) as string[];
  return (
    <article className={`combatant hero-side${ch.out !== 'fighting' ? ' is-out' : ''}`}>
      {picture && <BookPicture picture={picture} name={hero.name} />}
      <div className="combatant-head">
        <h3>{hero.name}</h3>
        <span className="stance-badge">{STANCES[ch.stance].label}</span>
      </div>
      <div className="combatant-stat">
        <span className="label-caps">Endurance</span>
        <b>
          {hero.resources.endurance}
          <span> / {hero.resources.enduranceMax || hero.resources.endurance}</span>
        </b>
      </div>
      <Bar value={hero.resources.endurance} max={hero.resources.enduranceMax} tone="endurance" mark={states.load} />
      <div className="combatant-row">
        <span>
          Hope <b>{hero.resources.hope}</b>
        </span>
        <span>
          Parry <b>{heroParry(combat, hero, ch)}</b>
        </span>
        <span>
          Protection <b>{totalProtection(hero.armour ?? [])}d</b>
        </span>
      </div>
      {hero.parry === undefined && (
        <p className="make-hint">No Parry on your sheet: assuming Wits + 12. Set it on the sheet.</p>
      )}
      {flags.length > 0 && (
        <div className="combatant-flags">
          {flags.map((f) => (
            <span key={f} className="badge">
              {f}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}

function FoeCard({ combat, foe, heroOf, picture }: { combat: Combat; foe: Foe; heroOf: (id: string) => Hero | undefined; picture?: WorldMap }) {
  return (
    <article className={`combatant foe-side${foe.status !== 'active' ? ' is-out' : ''}`}>
      {picture && <BookPicture picture={picture} name={foe.name} />}
      <div className="combatant-head">
        <h3>{foe.name}</h3>
        {foe.status !== 'active' ? (
          <span className="badge">{foe.status === 'defeated' ? 'Defeated' : 'Fled'}</span>
        ) : (
          foe.engaged &&
          combat.phase === 'close' && <span className="stance-badge">fighting {heroOf(foe.engaged)?.name}</span>
        )}
      </div>
      <div className="combatant-stat">
        <span className="label-caps">Endurance</span>
        <b>
          {foe.endurance}
          <span> / {foe.enduranceMax}</span>
        </b>
      </div>
      <Bar value={foe.endurance} max={foe.enduranceMax} tone="foe" />
      <div className="combatant-row">
        <span title="Fuels its abilities and extra dice; at 0 it is Weary">
          Hate <b>{foe.hate}</b>
        </span>
        <span title="Wounds it can take, and attacks it makes each round">
          Might <b>{foe.might}</b>
          {foe.wounds > 0 && <> · {foe.wounds} wound{foe.wounds > 1 ? 's' : ''}</>}
        </span>
        <span>
          Parry <b>+{foe.parry}</b>
        </span>
        <span>
          Armour <b>{foe.armour}d</b>
        </span>
      </div>
      <p className="combatant-attacks">
        {foe.attacks
          .map((a) => `${a.name} ${a.rating} (${a.damage}/${a.injury}${a.specials.length ? `, ${a.specials.join(', ')}` : ''})`)
          .join(' · ')}
      </p>
      {foe.fellAbilities && (
        <details className="make-more">
          <summary>What it can do</summary>
          <p>{foe.fellAbilities}</p>
        </details>
      )}
      {(foe.shaken || foe.penalty > 0) && (
        <div className="combatant-flags">
          {foe.shaken && <span className="badge">Shaken (Weary)</span>}
          {foe.penalty > 0 && <span className="badge">Pushed back</span>}
        </div>
      )}
    </article>
  );
}

// ── Stances ───────────────────────────────────────────────────────────

function StanceChoice({
  combat,
  heroOf,
  apply,
}: {
  combat: Combat;
  heroOf: (id: string) => Hero | undefined;
  apply: (c: Combat, e: LogEntry[]) => void;
}) {
  const fighting = combat.heroes.filter((h) => h.out === 'fighting');
  return (
    <div className="battle-panel">
      <p className="make-teach">
        <b>Round {combat.round}.</b> Each hero picks a <b>stance</b>: how boldly they fight this round. It
        changes the dice on both sides.
      </p>
      {fighting.map((ch) => {
        const hero = heroOf(ch.heroId);
        return (
          <div key={ch.heroId}>
            {fighting.length > 1 && <span className="label-caps">{hero?.name}</span>}
            <div className="stance-choices">
              {STANCE_ORDER.filter((s) => stanceAllowed(combat, ch.heroId, s)).map((s) => (
                <button
                  key={s}
                  className={ch.stance === s ? 'choice is-chosen' : 'choice'}
                  aria-pressed={ch.stance === s}
                  onClick={() => apply(updateHero(combat, ch.heroId, { stance: s }), [])}
                >
                  <span className="choice-name">{STANCES[s].label}</span>
                  <span className="choice-blurb">{STANCES[s].teach}</span>
                  <span className="choice-note">Task: {TASKS[STANCES[s].task].label}</span>
                </button>
              ))}
            </div>
            <p className="stance-picked" role="status">
              {hero?.name ?? 'This hero'} will fight <b>{STANCES[ch.stance].label}</b>.
              {fighting.length === 1 ? ' Press Fight! to begin the round.' : ''}
            </p>
          </div>
        );
      })}
      <button
        className="primary"
        onClick={() =>
          apply(beginHeroTurns(combat), [
            recordCombatEvent(
              combat.id,
              null,
              `Round ${combat.round}: ${fighting.map((h) => `${heroOf(h.heroId)?.name} fights ${STANCES[h.stance].label}`).join('; ')}.`,
            ),
          ])
        }
      >
        Fight!
      </button>
    </div>
  );
}

// ── The hero's turn ───────────────────────────────────────────────────

type Mode = 'menu' | 'attack' | 'task' | 'escape' | 'other';

function HeroTurn({
  chronicle,
  combat,
  dicePack,
  apply,
}: {
  chronicle: Chronicle;
  combat: Combat;
  dicePack: DicePack | null;
  apply: (c: Combat, e: LogEntry[], ch?: Chronicle) => void;
}) {
  const ch = currentHero(combat)!;
  const hero = chronicle.company.find((h) => h.id === ch.heroId)!;
  const [mode, setMode] = useState<Mode>('menu');
  const allowed = mainActionsAllowed(hero);

  /** The action is spent: another (Elf-lord), the next hero, or the foes. */
  function done(next: Combat, entries: LogEntry[], nextChronicle: Chronicle = chronicle) {
    const me = next.heroes.find((h) => h.heroId === ch.heroId)!;
    const spent = updateHero(next, ch.heroId, { actions: me.actions + 1 });
    const more = me.actions + 1 < allowed && me.out === 'fighting';
    apply(more ? spent : nextHero(spent), entries, nextChronicle);
  }

  if (!hero || ch.out !== 'fighting') {
    return (
      <div className="battle-panel">
        <button className="primary" onClick={() => apply(nextHero(combat), [])}>
          Continue
        </button>
      </div>
    );
  }

  const intro = (
    <p className="make-teach">
      <b>{hero.name}'s turn</b>
      {combat.phase === 'volleys' ? ' — an opening volley: shoot or throw before the lines meet.' : '.'}
      {allowed > 1 && ` (${hero.variant?.name}: ${allowed - ch.actions} main actions left this round.)`}
    </p>
  );

  if (ch.knockedBack) {
    return (
      <div className="battle-panel">
        {intro}
        <p className="visit-narration">You were knocked back: getting your footing again takes this action.</p>
        <button
          className="primary"
          onClick={() =>
            done(updateHero(combat, ch.heroId, { knockedBack: false }), [
              recordCombatEvent(combat.id, hero.id, `${hero.name} recovers their position.`),
            ])
          }
        >
          Recover your position
        </button>
      </div>
    );
  }

  const weapons = usableWeapons(combat, hero, ch);
  const task = TASKS[STANCES[ch.stance].task];
  const canTask = combat.phase === 'close' && !(STANCES[ch.stance].task === 'protect' && combat.heroes.length < 2);
  const canEscape = combat.phase === 'close' && ['rearward', 'defensive', 'skirmish'].includes(ch.stance);

  if (mode === 'attack' || mode === 'escape') {
    return (
      <div className="battle-panel">
        {intro}
        <AttackFlow
          chronicle={chronicle}
          combat={combat}
          ch={ch}
          hero={hero}
          weapons={weapons}
          escaping={mode === 'escape'}
          dicePack={dicePack}
          onDone={done}
          onCancel={() => setMode('menu')}
        />
      </div>
    );
  }

  if (mode === 'task') {
    return (
      <div className="battle-panel">
        {intro}
        <TaskFlow chronicle={chronicle} combat={combat} ch={ch} hero={hero} dicePack={dicePack} onDone={done} onCancel={() => setMode('menu')} />
      </div>
    );
  }

  if (mode === 'other') {
    return (
      <div className="battle-panel">
        {intro}
        <OtherAction onDone={(text) => done(combat, [recordCombatEvent(combat.id, hero.id, `${hero.name}: ${text}`)])} onCancel={() => setMode('menu')} />
      </div>
    );
  }

  return (
    <div className="battle-panel">
      {intro}
      <div className="visit-actions">
        {weapons.length > 0 ? (
          <button className="choice" onClick={() => setMode('attack')}>
            <span className="choice-name">Attack</span>
            <span className="choice-blurb">{weapons.map((w) => w.name).join(', ')}</span>
          </button>
        ) : (
          <p className="make-hint">
            {combat.phase === 'volleys' || !STANCES[ch.stance].close
              ? 'You have no bow or throwing weapon for this.'
              : 'You carry no weapon for close combat. Add weapons on your sheet.'}
          </p>
        )}
        {canTask && (
          <button className="choice" onClick={() => setMode('task')}>
            <span className="choice-name">{task.label}</span>
            <span className="choice-blurb">{task.teach}</span>
            <span className="choice-note">{task.skills.join(' or ')}</span>
          </button>
        )}
        {canEscape && (
          <button className="choice" onClick={() => (ch.stance === 'rearward' ? done(updateHero(combat, ch.heroId, { out: 'escaped' }), [recordCombatEvent(combat.id, hero.id, `${hero.name} slips away from the fight.`)]) : setMode('escape'))}>
            <span className="choice-name">Try to escape</span>
            <span className="choice-blurb">
              {ch.stance === 'rearward'
                ? 'From the back of the fight you simply leave.'
                : ch.stance === 'skirmish'
                  ? 'Roll a ranged attack, without the Skirmish penalty: on a success you get away instead of doing damage.'
                  : 'Roll your attack: on a success you leave the battlefield instead of doing damage.'}
            </span>
          </button>
        )}
        <button className="choice" onClick={() => setMode('other')}>
          <span className="choice-name">Something else</span>
          <span className="choice-blurb">Carry a friend, grab a fallen weapon, call out… Unsure how it goes? Ask the Oracle.</span>
        </button>
      </div>
    </div>
  );
}

function DiceNotes({ notes }: { notes: DiceNote[] }) {
  if (notes.length === 0) return null;
  return (
    <ul className="dice-notes">
      {notes.map((n) => (
        <li key={n.why}>
          {n.dice > 0 ? '+' : '−'}
          {Math.abs(n.dice)}d: {n.why}
        </li>
      ))}
    </ul>
  );
}

function AttackFlow({
  chronicle,
  combat,
  ch,
  hero,
  weapons,
  escaping,
  dicePack,
  onDone,
  onCancel,
}: {
  chronicle: Chronicle;
  combat: Combat;
  ch: CombatHero;
  hero: Hero;
  weapons: Weapon[];
  escaping: boolean;
  dicePack: DicePack | null;
  onDone: (c: Combat, e: LogEntry[], ch?: Chronicle) => void;
  onCancel: () => void;
}) {
  const foes = activeFoes(combat);
  const engaged = foes.filter((f) => f.engaged === ch.heroId);
  const [foeId, setFoeId] = useState((engaged[0] ?? foes[0])?.id ?? '');
  const [weaponId, setWeaponId] = useState(weapons[0]?.id ?? '');
  const [twoHanded, setTwoHanded] = useState(false);
  const [result, setResult] = useState<{ r: SkillRollResult; entry: LogEntry } | null>(null);
  const [spent, setSpent] = useState<SpecialDamage[]>([]);
  const foe = foes.find((f) => f.id === foeId) ?? foes[0];
  const weapon = weapons.find((w) => w.id === weaponId) ?? weapons[0];
  if (!foe || !weapon) return <button onClick={onCancel}>Back</button>;

  const ranged = combat.phase === 'volleys' || !STANCES[ch.stance].close || isRangedWeapon(weapon);
  const strengthTn = targetNumber(hero.attributes.strength, chronicle.company.length) + (hero.targetNumberModifiers?.strength ?? 0);
  const tn = heroAttackTn(strengthTn, foe);
  const prof = weapon.proficiency;
  const brawling = prof.toLowerCase() === 'brawling';
  // Brawling rolls your best weapon skill, losing a die (core p.67).
  const rank = brawling ? Math.max(0, ...Object.values(hero.combatProficiencies)) : (hero.combatProficiencies[prof] ?? 0);
  const notes = [...heroAttackModifiers(combat, ch, ranged, escaping), ...(brawling ? [{ dice: -1, why: 'Brawling: dagger, club or bare hands' }] : [])];
  const delta = notes.reduce((s, n) => s + n.dice, 0);

  if (!result) {
    return (
      <div className="attack-flow">
        <div className="attack-setup">
          <label className="make-field">
            <span className="label-caps">Target</span>
            <select value={foe.id} onChange={(e) => setFoeId(e.target.value)}>
              {foes.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.endurance} Endurance){f.engaged === ch.heroId ? ' · fighting you' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="make-field">
            <span className="label-caps">Weapon</span>
            <select value={weapon.id} onChange={(e) => setWeaponId(e.target.value)}>
              {weapons.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} (Damage {w.damage}, Injury {w.injury})
                </option>
              ))}
            </select>
          </label>
          {gripChoice(weapon) && !(combat.phase === 'volleys' && isThrowable(weapon)) && (
            <label className="battle-check">
              <input type="checkbox" checked={twoHanded} onChange={(e) => setTwoHanded(e.target.checked)} />
              Two-handed grip (more Injury and a harder Heavy Blow, but no shield)
            </label>
          )}
        </div>
        <p className="make-hint-plain">
          {escaping ? 'Escape: roll' : 'Roll'} <b>{prof}</b> ({rank} {brawling ? 'dice from your best weapon skill' : 'dice'}) against{' '}
          <b>TN {tn}</b>: your Strength TN {strengthTn} plus {foe.name}'s Parry {foe.parry}.
        </p>
        <DiceNotes notes={notes} />
        <RollPanel
          hero={hero}
          companySize={chronicle.company.length}
          diceInputMode={chronicle.diceInputMode}
          dicePack={dicePack}
          skillOptions={{ [prof]: rank }}
          skillLabel="Weapon skill"
          initialAttribute="strength"
          initialTargetNumber={tn}
          successDiceDelta={delta}
          oneShot
          onResolved={({ skillName, result: r, inputMode }) =>
            setResult({ r, entry: recordSkillRoll(hero.id, skillName, r, inputMode, combat.id) })
          }
        />
        <button className="ghost" onClick={onCancel}>
          Back
        </button>
      </div>
    );
  }

  const { r, entry: rollEntry } = result;
  // Hope spent on the attack is taken in the same save (core p.18).
  const hope = spendHopeIfUsed(chronicle, hero.id, r, combat.id);
  const entry = rollEntry;
  const finishAttack = (c: Combat, entries: LogEntry[]) => onDone(c, [...hope.entries, ...entries], hope.chronicle);
  // Bonus dice from a task are used up by this attack.
  const base = updateHero(combat, ch.heroId, ranged || !ch.nextAttackRangedOnly ? { nextAttackDice: 0, nextAttackRangedOnly: false } : {});

  const dice = <RolledDice result={r} />;

  if (!r.success) {
    return (
      <div className="attack-flow">
        {dice}
        <p className="visit-narration">{escaping ? 'You cannot break away.' : `You miss ${foe.name}.`}</p>
        <button className="primary" onClick={() => finishAttack(base, [entry, recordCombatEvent(combat.id, hero.id, escaping ? `${hero.name} tries to break away, and fails.` : `${hero.name} attacks ${foe.name} with ${weapon.name} and misses.`)])}>
          Continue
        </button>
      </div>
    );
  }

  if (escaping) {
    return (
      <div className="attack-flow">
        {dice}
        <p className="visit-narration">You break away and leave the fight behind.</p>
        <button className="primary" onClick={() => finishAttack(updateHero(base, ch.heroId, { out: 'escaped' }), [entry, recordCombatEvent(combat.id, hero.id, `${hero.name} escapes the fight.`)])}>
          Continue
        </button>
      </div>
    );
  }

  const icons = r.sixCount;
  const options = availableSpecials(hero, ch, weapon, foe, ranged);
  const hit = resolveHeroHit(hero, weapon, twoHanded, r.featDieUsed, spent);
  const left = icons - spent.length;

  return (
    <>
    {dice}
    <SpecialsAndStrike
      key={spent.length}
      combat={base}
      hero={hero}
      foe={foe}
      weapon={weapon}
      twoHanded={twoHanded}
      icons={icons}
      left={left}
      options={options}
      spent={spent}
      setSpent={setSpent}
      damage={hit.damage}
      piercing={hit.piercing}
      onStrike={(next, entries) => finishAttack(next, [entry, ...entries])}
      hitParry={hit.parryBonus}
      thrust={hit.thrust}
    />
    </>
  );
}

/** The hero's dice, kept in view once rolled. */
function RolledDice({ result }: { result: SkillRollResult }) {
  const feat = result.featDieUsed;
  return (
    <div className="rolled">
      <div className="roll-dice" aria-label="Your dice">
        <DiceGroup label="Feat die (d12)">
          <FeatChip face={feat} />
        </DiceGroup>
        {result.successDiceRolled.length > 0 && (
          <DiceGroup label="Success dice (d6)">
            {result.successDiceRolled.map((d, i) => (
              <SuccessChip key={i} face={d} negated={result.effectiveSuccessValues[i] === 0} />
            ))}
          </DiceGroup>
        )}
      </div>
      <p className="roll-math">
        {result.total} against TN {result.targetNumber}
        {result.sixCount > 0 && ` · ${result.sixCount} ${result.sixCount === 1 ? 'six' : 'sixes'}`}
      </p>
    </div>
  );
}

function SpecialsAndStrike({
  combat,
  hero,
  foe,
  weapon,
  twoHanded,
  icons,
  left,
  options,
  spent,
  setSpent,
  damage,
  piercing,
  hitParry,
  thrust,
  onStrike,
}: {
  combat: Combat;
  hero: Hero;
  foe: Foe;
  weapon: Weapon;
  twoHanded: boolean;
  icons: number;
  left: number;
  options: SpecialDamage[];
  spent: SpecialDamage[];
  setSpent: (s: SpecialDamage[]) => void;
  damage: number;
  piercing: boolean;
  hitParry: number;
  thrust: boolean;
  onStrike: (c: Combat, e: LogEntry[]) => void;
}) {
  const [protection, setProtection] = useState<{ r: SkillRollResult; hate: boolean } | null>(null);
  const injury = weaponInjury(weapon, twoHanded);

  function strike() {
    let next = damageFoe(combat, foe.id, damage, false);
    next = updateHero(next, hero.id, { parryBonus: (combat.heroes.find((h) => h.heroId === hero.id)?.parryBonus ?? 0) + hitParry });
    if (thrust) next = updateFoe(next, foe.id, { penalty: foe.penalty + 1 });
    const entries = [
      recordCombatEvent(combat.id, hero.id, `${hero.name} hits ${foe.name} with ${weapon.name} for ${damage} Endurance${spent.length ? ` (${spent.map((s) => SPECIAL_LABEL[s].label).join(', ')})` : ''}.`),
    ];
    const after = next.foes.find((f) => f.id === foe.id)!;
    if (after.status !== 'active') {
      entries.push(recordCombatEvent(combat.id, hero.id, `${foe.name} falls.`));
      onStrike(next, entries);
      return;
    }
    if (!piercing) {
      onStrike(next, entries);
      return;
    }
    // Piercing Blow: the foe rolls Protection against the weapon's Injury,
    // spending Hate for a die when it can (Strider p.15: a clear advantage).
    const canHate = after.hate > 0 && after.hateSpent < after.might;
    const feat = foeFace(combat, rollFeatDie());
    const dice = Array.from({ length: Math.max(0, after.armour + (canHate ? 1 : 0) - after.penalty) }, rollSuccessDie);
    const r = resolveSkillRoll({ featDice: [feat], favourMode: 'normal', successDice: dice, targetNumber: injury, weary: after.hate === 0 || after.shaken });
    let resolved = canHate ? updateFoe(next, foe.id, { hate: after.hate - 1, hateSpent: after.hateSpent + 1 }) : next;
    entries.push(recordCombatEvent(combat.id, hero.id, `Piercing Blow! ${foe.name} rolls Protection: ${r.total} against Injury ${injury}${canHate ? ' (spending 1 Hate)' : ''} — ${r.success ? 'it holds' : 'Wounded'}.`));
    if (!r.success) {
      resolved = damageFoe(resolved, foe.id, 0, true);
      if (resolved.foes.find((f) => f.id === foe.id)?.status !== 'active') entries.push(recordCombatEvent(combat.id, hero.id, `${foe.name} is slain.`));
    }
    setProtection({ r, hate: canHate });
    setPending({ next: resolved, entries });
  }
  const [pending, setPending] = useState<{ next: Combat; entries: LogEntry[] } | null>(null);

  if (pending && protection) {
    return (
      <div className="attack-flow">
        <p className="visit-narration">
          Piercing Blow! {foe.name} rolls Protection, {foe.armour} dice{protection.hate ? ' plus 1 for Hate' : ''}, against your weapon's
          Injury {injury}: <b>{protection.r.total}</b>. {protection.r.success ? 'Its armour holds.' : 'It is Wounded!'}
        </p>
        <button className="primary" onClick={() => onStrike(pending.next, pending.entries)}>
          Continue
        </button>
      </div>
    );
  }

  return (
    <div className="attack-flow">
      <p className="visit-narration">
        A hit on {foe.name}: <b>{damage} Endurance</b>
        {piercing && <> — and a <b>Piercing Blow</b>: it must roll to avoid a Wound</>}.
      </p>
      {icons > 0 && (
        <div>
          <p className="make-hint-plain">
            <b>
              {left} of {icons} six{icons > 1 ? 'es' : ''} to spend.
            </b>{' '}
            Each six (a Success icon) buys one of these:
          </p>
          <div className="visit-actions">
            {options.map((o) => (
              <button key={o} className="choice" disabled={left <= 0 || (o === 'thrust' && spent.includes('thrust'))} onClick={() => setSpent([...spent, o])}>
                <span className="choice-name">
                  {SPECIAL_LABEL[o].label}
                  {spent.filter((s) => s === o).length > 0 && ` ×${spent.filter((s) => s === o).length}`}
                </span>
                <span className="choice-blurb">{SPECIAL_LABEL[o].teach}</span>
              </button>
            ))}
          </div>
          {spent.length > 0 && (
            <button className="ghost" onClick={() => setSpent([])}>
              Spend them differently
            </button>
          )}
        </div>
      )}
      <button className="primary" onClick={strike}>
        Strike
      </button>
    </div>
  );
}

function TaskFlow({
  chronicle,
  combat,
  ch,
  hero,
  dicePack,
  onDone,
  onCancel,
}: {
  chronicle: Chronicle;
  combat: Combat;
  ch: CombatHero;
  hero: Hero;
  dicePack: DicePack | null;
  onDone: (c: Combat, e: LogEntry[], ch?: Chronicle) => void;
  onCancel: () => void;
}) {
  const kind = STANCES[ch.stance].task;
  const task = TASKS[kind];
  const others = combat.heroes.filter((h) => h.heroId !== ch.heroId && h.out === 'fighting' && STANCES[h.stance].close);
  const [protectId, setProtectId] = useState(others[0]?.heroId ?? '');
  const [pending, setPending] = useState<null | (() => void)>(null);
  const skills: Record<string, number> = {};
  for (const s of task.skills) skills[s] = hero.skills[s] ?? 0;

  function effect(r: SkillRollResult): { next: Combat; text: string } {
    const icons = r.sixCount;
    if (!r.success) return { next: combat, text: `${hero.name} attempts ${task.label}, without effect.` };
    if (kind === 'intimidate') {
      const reach = icons >= 2 ? Infinity : icons === 1 ? 2 : 1;
      let next = combat;
      for (const f of activeFoes(combat)) if (f.might <= reach) next = updateFoe(next, f.id, { shaken: true });
      return { next, text: `${hero.name}'s fury shakes the foes: ${reach === Infinity ? 'all of them' : `those of Might ${reach} or less`} are Weary this round.` };
    }
    if (kind === 'rally') {
      const reach: CombatStance[] = icons >= 2 ? ['forward', 'open', 'defensive'] : icons === 1 ? ['forward', 'open'] : ['forward'];
      let next = combat;
      for (const h of combat.heroes) if (reach.includes(h.stance)) next = updateHero(next, h.heroId, { nextAttackDice: h.nextAttackDice + 1, nextAttackRangedOnly: false });
      return { next, text: `${hero.name} rallies the Company: those fighting ${reach.join(', ')} gain a die on their next attack.` };
    }
    if (kind === 'protect') {
      const t = combat.heroes.find((h) => h.heroId === protectId);
      return {
        next: t ? updateHero(combat, t.heroId, { protectedDice: t.protectedDice + 1 + icons }) : combat,
        text: `${hero.name} shields ${chronicle.company.find((h) => h.id === protectId)?.name}: the next attack on them loses ${1 + icons} ${1 + icons === 1 ? 'die' : 'dice'}.`,
      };
    }
    return {
      next: updateHero(combat, ch.heroId, { nextAttackDice: ch.nextAttackDice + 1 + icons, nextAttackRangedOnly: true }),
      text: `${hero.name} ${kind === 'prepare' ? 'takes careful aim' : 'gains ground'}: +${1 + icons} ${1 + icons === 1 ? 'die' : 'dice'} on their next shot.`,
    };
  }

  return (
    <div className="attack-flow">
      <p className="make-hint-plain">
        <b>{task.label}.</b> {task.teach}
      </p>
      {kind === 'protect' && (
        <label className="make-field">
          <span className="label-caps">Protect</span>
          <select value={protectId} onChange={(e) => setProtectId(e.target.value)}>
            {others.map((h) => (
              <option key={h.heroId} value={h.heroId}>
                {chronicle.company.find((x) => x.id === h.heroId)?.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <RollPanel
        hero={hero}
        companySize={chronicle.company.length}
        diceInputMode={chronicle.diceInputMode}
        dicePack={dicePack}
        skillOptions={skills}
        skillLabel="Skill"
        oneShot
        onResolved={({ skillName, result, inputMode }) => {
          const { next, text } = effect(result);
          const hope = spendHopeIfUsed(chronicle, hero.id, result, combat.id);
          setPending(() => () => onDone(next, [recordSkillRoll(hero.id, skillName, result, inputMode, combat.id), ...hope.entries, recordCombatEvent(combat.id, hero.id, text)], hope.chronicle));
        }}
      />
      {pending ? (
        <button className="primary" onClick={pending}>
          Continue
        </button>
      ) : (
        <button className="ghost" onClick={onCancel}>
          Back
        </button>
      )}
    </div>
  );
}

function OtherAction({ onDone, onCancel }: { onDone: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState('');
  return (
    <div className="attack-flow">
      <label className="make-field">
        <span className="label-caps">What do you do?</span>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="I drag Bilbo out of the fight" />
      </label>
      <p className="make-hint">
        It takes your main action. If it needs a roll, make it on the Company tab; if you're unsure how it turns out, ask the Oracle.
      </p>
      <div className="make-actions">
        <button onClick={onCancel}>Back</button>
        <button className="primary" disabled={!text.trim()} onClick={() => onDone(text.trim())}>
          Done
        </button>
      </div>
    </div>
  );
}

// ── The foes' turn ────────────────────────────────────────────────────

function FoeTurn({
  chronicle,
  combat,
  dicePack,
  apply,
}: {
  chronicle: Chronicle;
  combat: Combat;
  dicePack: DicePack | null;
  apply: (c: Combat, e: LogEntry[], ch?: Chronicle) => void;
}) {
  const head = combat.foeQueue[0];
  const [spendHate, setSpendHate] = useState(false);
  const [attackName, setAttackName] = useState('');
  const [roll, setRoll] = useState<SkillRollResult | null>(null);
  const [rawFace, setRawFace] = useState<ReturnType<typeof rollFeatDie> | null>(null);
  const [stage, setStage] = useState<'roll' | 'hit' | 'protection' | 'done'>('roll');
  const [taken, setTaken] = useState<{ chronicle: Chronicle; combat: Combat; entries: LogEntry[]; injury: number } | null>(null);

  if (!head) {
    return (
      <div className="battle-panel">
        <p className="make-teach">The foes have acted.</p>
        <button className="primary" onClick={() => apply(endRound(combat), [])}>
          {combat.phase === 'volleys' && combat.volleysLeft > 1 ? 'Next volley' : combat.phase === 'volleys' ? 'Close to fighting distance' : 'Next round'}
        </button>
      </div>
    );
  }

  const foe = combat.foes.find((f) => f.id === head.foeId)!;
  const ch = combat.heroes.find((h) => h.heroId === head.heroId)!;
  const hero = chronicle.company.find((h) => h.id === head.heroId)!;
  const pop = (c: Combat) => ({ ...c, foeQueue: c.foeQueue.slice(1) });

  if (!foe || foe.status !== 'active' || !ch || ch.out !== 'fighting' || !hero) {
    return (
      <div className="battle-panel">
        <button className="primary" onClick={() => apply(pop(combat), [])}>
          Continue
        </button>
      </div>
    );
  }

  const usable = foe.attacks.filter((a) => (combat.phase === 'volleys' || ch.stance === 'rearward' ? a.ranged : true));
  const attack: FoeAttack = usable.find((a) => a.name === attackName) ?? bestAttack(combat, foe, ch) ?? usable[0];
  const tn = heroParry(combat, hero, ch);
  const notes = foeAttackModifiers(combat, foe, ch, attack);
  const canHate = foe.hate > 0 && foe.hateSpent < foe.might;
  if (spendHate && canHate) notes.push({ dice: 1, why: `${foe.name} spends 1 Hate` });
  const delta = notes.reduce((s, n) => s + n.dice, 0);
  const weary = foe.hate === 0 || foe.shaken;

  function rollIt() {
    const raw = rollFeatDie();
    const face = foeFace(combat, raw);
    const dice = Array.from({ length: Math.max(0, attack.rating + delta) }, rollSuccessDie);
    setRawFace(raw);
    setRoll(resolveSkillRoll({ featDice: [face], favourMode: 'normal', successDice: dice, targetNumber: tn, weary }));
    setStage('hit');
  }

  const afterHate = spendHate && canHate ? updateFoe(combat, foe.id, { hate: foe.hate - 1, hateSpent: foe.hateSpent + 1 }) : combat;
  // The attack on a protected hero has been made: the protection is used.
  const afterProtect = ch.protectedDice > 0 ? updateHero(afterHate, ch.heroId, { protectedDice: 0 }) : afterHate;

  if (stage === 'roll') {
    return (
      <div className="battle-panel">
        <p className="make-teach">
          <b>
            {foe.name} attacks {hero.name}
          </b>
          {foe.might > 1 && ` (it can attack ${foe.might} times a round)`}. Playing alone, you roll for the foe: the app does it,
          and reads the Feat die the Enemy's way — the Eye is its best result.
        </p>
        {usable.length > 1 && (
          <label className="make-field">
            <span className="label-caps">With</span>
            <select value={attack.name} onChange={(e) => setAttackName(e.target.value)}>
              {usable.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.name} {a.rating} ({a.damage}/{a.injury})
                </option>
              ))}
            </select>
          </label>
        )}
        <p className="make-hint-plain">
          {attack.name}: <b>{Math.max(0, attack.rating + delta)} dice</b> against your Parry, <b>TN {tn}</b>
          {weary && ' — it is Weary, so 1-3 on its dice count as nothing'}.
        </p>
        <DiceNotes notes={notes} />
        {canHate && (
          <label className="battle-check">
            <input type="checkbox" checked={spendHate} onChange={(e) => setSpendHate(e.target.checked)} />
            Spend 1 of its {foe.hate} Hate for an extra die (you decide for the foe; Strider Mode says it uses what gives a clear
            advantage)
          </label>
        )}
        <button className="primary" onClick={rollIt}>
          Roll its attack
        </button>
      </div>
    );
  }

  if (stage === 'hit' && roll) {
    const shown = <FoeDice raw={rawFace!} result={roll} />;
    if (!roll.success) {
      return (
        <div className="battle-panel">
          {shown}
          <p className="visit-narration">
            {foe.name} misses {hero.name} ({roll.total} against {tn}).
          </p>
          <button className="primary" onClick={() => apply(pop(afterProtect), [recordCombatEvent(combat.id, hero.id, `${foe.name} attacks ${hero.name} with ${attack.name} and misses.`)])}>
            Continue
          </button>
        </div>
      );
    }
    const specials = foeSpecials(attack, roll.sixCount);
    const damage = foeHitDamage(foe, attack, specials);
    const piercing = foePiercing(roll.featDieUsed, specials.includes('Pierce'));
    const elf = adjustResourceChange(hero, 'endurance', -damage, { injury: true });
    const fullLoss = -elf.delta;
    const halved = knockbackLoss(fullLoss);
    const breaks = specials.includes('Break Shield') && !ch.shieldBroken && (hero.armour ?? []).some((a) => a.slot === 'shield' && !/\(/.test(a.name));

    function take(knockback: boolean) {
      const loss = knockback ? halved : fullLoss;
      let c = afterProtect;
      if (knockback) c = updateHero(c, ch.heroId, { knockbackUsed: true, knockedBack: true });
      if (breaks) c = updateHero(c, ch.heroId, { shieldBroken: true });
      const r = changeResource(chronicle, hero.id, 'endurance', -loss, chronicle.diceInputMode, combat.id);
      let nextCh = r.chronicle;
      const entries: LogEntry[] = [
        recordCombatEvent(combat.id, hero.id, `${foe.name} hits ${hero.name} with ${attack.name}${specials.length ? ` (${specials.join(', ')})` : ''}: ${loss} Endurance${knockback ? ', halved by giving ground' : ''}${elf.note ? `, ${elf.note}` : ''}.`),
        r.logEntry,
      ];
      if (breaks) entries.push(recordCombatEvent(combat.id, hero.id, `${hero.name}'s shield is smashed.`));
      if (specials.includes('Seize')) entries.push(recordCombatEvent(combat.id, hero.id, `${hero.name} is seized: only Forward stance and Brawling attacks until a six on an attack frees them.`));
      const left = nextCh.company.find((h) => h.id === hero.id)!.resources.endurance;
      if (left <= 0) {
        c = updateHero(c, ch.heroId, { out: 'unconscious' });
        entries.push(recordCombatEvent(combat.id, hero.id, `${hero.name} drops, unconscious.`));
      }
      if (piercing) {
        setTaken({ chronicle: nextCh, combat: c, entries, injury: attack.injury });
        setStage('protection');
      } else {
        apply(pop(c), entries, nextCh);
      }
      void nextCh;
    }

    return (
      <div className="battle-panel">
        {shown}
        <p className="visit-narration">
          {foe.name} hits {hero.name} ({roll.total} against {tn}): <b>{fullLoss} Endurance</b>
          {specials.length > 0 && <> ({specials.join(', ')})</>}
          {piercing && <> — and a <b>Piercing Blow</b></>}
          {breaks && <> — your shield is smashed</>}.
        </p>
        {elf.note && <p className="make-hint">{elf.note}.</p>}
        <div className="visit-actions">
          <button className="choice" onClick={() => take(false)}>
            <span className="choice-name">Take the blow</span>
            <span className="choice-blurb">Lose {fullLoss} Endurance.</span>
          </button>
          {!ch.knockbackUsed && (
            <button className="choice" onClick={() => take(true)}>
              <span className="choice-name">Give ground (knockback)</span>
              <span className="choice-blurb">Lose only {halved}, but your next main action goes on recovering your footing. Once a round.</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (stage === 'protection' && taken) {
    const bonus = protectionRollBonus(hero.armour ?? []);
    const dice = totalProtection(hero.armour ?? []);
    const hurt = taken.chronicle.company.find((h) => h.id === hero.id)!;
    return (
      <div className="battle-panel">
        <p className="make-teach">
          <b>Piercing Blow.</b> Roll <b>Protection</b>: a Feat die plus a die for each point of your armour ({dice}), against the
          weapon's Injury, <b>TN {taken.injury}</b>
          {bonus > 0 && ` (lowered by ${bonus} for close-fitting armour)`}. Fail, and you are Wounded.
        </p>
        <RollPanel
          hero={hurt}
          companySize={chronicle.company.length}
          diceInputMode={chronicle.diceInputMode}
          dicePack={dicePack}
          skillOptions={{ Protection: dice }}
          skillLabel="Roll"
          initialTargetNumber={taken.injury - bonus}
          oneShot
          onResolved={({ skillName, result, inputMode }) => {
            const hope = spendHopeIfUsed(taken.chronicle, hero.id, result, combat.id);
            const entries = [...taken.entries, recordSkillRoll(hero.id, skillName, result, inputMode, combat.id), ...hope.entries];
            if (result.success) {
              entries.push(recordCombatEvent(combat.id, hero.id, `${hero.name}'s armour holds.`));
              setTaken({ ...taken, chronicle: hope.chronicle, entries });
              setStage('done');
              return;
            }
            const latest = hope.chronicle.company.find((h) => h.id === hero.id) ?? hurt;
            const wounded = woundHero(hope.chronicle, taken.combat, latest, combat.id);
            setTaken({ chronicle: wounded.chronicle, combat: wounded.combat, entries: [...entries, ...wounded.entries], injury: taken.injury });
            setStage('done');
          }}
        />
      </div>
    );
  }

  if (stage === 'done' && taken) {
    return (
      <div className="battle-panel">
        <p className="visit-narration">{taken.entries[taken.entries.length - 1]?.prose}</p>
        <button className="primary" onClick={() => apply(pop(taken.combat), taken.entries, taken.chronicle)}>
          Continue
        </button>
      </div>
    );
  }

  return null;
}

function FoeDice({ raw, result }: { raw: ReturnType<typeof rollFeatDie>; result: SkillRollResult }) {
  return (
    <div className="roll-dice" aria-label="The foe's dice">
      <DiceGroup label="Feat die (d12)">
        <FeatChip face={raw} foe />
      </DiceGroup>
      {result.successDiceRolled.length > 0 && (
        <DiceGroup label="Success dice (d6)">
          {result.successDiceRolled.map((d, i) => (
            <SuccessChip key={i} face={d} negated={result.effectiveSuccessValues[i] === 0} />
          ))}
        </DiceGroup>
      )}
    </div>
  );
}

/** A failed Protection roll (core p.101): the first Wound is rolled for
 * severity; a second leaves the hero Dying. Variant rules (an Elf-lord's)
 * take precedence. */
function woundHero(chronicle: Chronicle, combat: Combat, hero: Hero, combatId: string): { chronicle: Chronicle; combat: Combat; entries: LogEntry[] } {
  const entries: LogEntry[] = [];
  const setHero = (patch: Partial<Hero>) => ({ ...chronicle, company: chronicle.company.map((h) => (h.id === hero.id ? { ...h, ...patch } : h)) });
  if (heroEffects(hero).resilientWounds) {
    if (!hero.wounded) {
      entries.push(recordCombatEvent(combatId, hero.id, `${hero.name} is Wounded; as ${hero.variant?.name}, no severity roll is needed — it counts as a Gandalf rune.`));
      return { chronicle: setHero({ wounded: true }), combat: updateHero(combat, hero.id, { moderateWound: true }), entries };
    }
    const face = rollFeatDie();
    const o = repeatWoundOutcome(face);
    if (o.kind === 'unharmed') {
      entries.push(recordCombatEvent(combatId, hero.id, `${hero.name} is Wounded again but rolls a Gandalf rune: unharmed.`));
      return { chronicle, combat, entries };
    }
    if (o.kind === 'endurance') {
      const r = changeResource(chronicle, hero.id, 'endurance', -o.amount, chronicle.diceInputMode, combatId);
      const left = r.chronicle.company.find((h) => h.id === hero.id)!.resources.endurance;
      entries.push(r.logEntry, recordCombatEvent(combatId, hero.id, `${hero.name} is Wounded again: loses ${o.amount} Endurance${left <= 0 ? ' and is Dying' : ''}.`));
      return { chronicle: left <= 0 ? { ...r.chronicle, company: r.chronicle.company.map((h) => (h.id === hero.id ? { ...h, dying: true } : h)) } : r.chronicle, combat: left <= 0 ? updateHero(combat, hero.id, { out: 'dying' }) : combat, entries };
    }
  }
  if (hero.wounded) {
    const r = setResource(chronicle, hero.id, 'endurance', 0, chronicle.diceInputMode, combatId);
    entries.push(r.logEntry, recordCombatEvent(combatId, hero.id, `${hero.name} is Wounded a second time: unconscious and Dying. A HEALING roll within the hour, or they die.`));
    return { chronicle: { ...r.chronicle, company: r.chronicle.company.map((h) => (h.id === hero.id ? { ...h, dying: true } : h)) }, combat: updateHero(combat, hero.id, { out: 'dying' }), entries };
  }
  const severity = woundSeverity(rollFeatDie());
  if (severity.kind === 'moderate') {
    entries.push(recordCombatEvent(combatId, hero.id, `${hero.name} is Wounded — a Moderate Injury: it will mend when the fight is over.`));
    return { chronicle: setHero({ wounded: true }), combat: updateHero(combat, hero.id, { moderateWound: true }), entries };
  }
  if (severity.kind === 'severe') {
    entries.push(recordCombatEvent(combatId, hero.id, `${hero.name} is Wounded — a Severe Injury that will take ${severity.days} days to mend.`));
    return { chronicle: setHero({ wounded: true, injuryDays: severity.days }), combat, entries };
  }
  const r = setResource(chronicle, hero.id, 'endurance', 0, chronicle.diceInputMode, combatId);
  entries.push(r.logEntry, recordCombatEvent(combatId, hero.id, `${hero.name} is Wounded — a Grievous Injury: unconscious and Dying. A HEALING roll within the hour, or they die.`));
  return {
    chronicle: { ...r.chronicle, company: r.chronicle.company.map((h) => (h.id === hero.id ? { ...h, wounded: true, dying: true } : h)) },
    combat: updateHero(combat, hero.id, { out: 'dying' }),
    entries,
  };
}

function EndForm({ onEnd }: { onEnd: (outcome: string) => void }) {
  const [text, setText] = useState('');
  return (
    <div className="make-actions">
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="The Orcs flee into the hills" aria-label="How did it end?" />
      <button disabled={!text.trim()} onClick={() => onEnd(text.trim())}>
        End the fight
      </button>
    </div>
  );
}

// ── Setting up a fight ────────────────────────────────────────────────

function BattleSetup({
  chronicle,
  bestiary,
  onBegin,
  onOpenPlaces,
  onPractice,
}: {
  chronicle: Chronicle;
  bestiary: AdversaryTemplate[];
  onBegin: (c: Combat) => void;
  onOpenPlaces?: () => void;
  onPractice?: () => void;
}) {
  const [name, setName] = useState('');
  const [foes, setFoes] = useState<Foe[]>([]);
  const [pick, setPick] = useState(bestiary[0]?.id ?? '');
  const [count, setCount] = useState(1);
  const [volleys, setVolleys] = useState(1);
  const [custom, setCustom] = useState({ name: '', level: 3, endurance: 12, might: 1, hate: 3, parry: 0, armour: 1, attack: '', rating: 2, damage: 3, injury: 14 });

  function add(t: AdversaryTemplate, n: number) {
    setFoes((f) => [...f, ...Array.from({ length: n }, () => foeFromTemplate(t))]);
  }

  return (
    <section className="battle">
      <header className="battle-head">
        <h2>To arms</h2>
        <p className="make-teach">
          Set up a fight: who you face, and how far apart you start. Battles in a landmark set themselves up; this is for the
          fights your own story brings.
        </p>
      </header>
      {onPractice && (
        <div className="fight-banner practice-banner">
          <span>
            <b>New to fights?</b> Learn how one works in a practice fight against a weak bandit, with a coach explaining each
            step. Nothing is saved.
          </span>
          <button className="primary" onClick={onPractice}>
            Practise with a coach
          </button>
        </div>
      )}
      {(chronicle.landmarkVisits ?? []).some((v) => v.status === 'active' && v.queue[0]?.step.type === 'combat') && (
        <div className="fight-banner" role="status">
          <span>
            A fight is waiting in <b>Places</b>: go there and press <b>To arms!</b> to begin it here, foes and all.
          </span>
          {onOpenPlaces && (
            <button className="primary" onClick={onOpenPlaces}>
              Go to Places
            </button>
          )}
        </div>
      )}
      <div className="battle-panel">
        <label className="make-field">
          <span className="label-caps">Name this fight</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ambush at the ford" />
        </label>

        {bestiary.length > 0 ? (
          <div className="battle-add">
            <label className="make-field">
              <span className="label-caps">Foes from your bestiary</span>
              <select value={pick} onChange={(e) => setPick(e.target.value)}>
                {bestiary.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="make-field">
              <span className="label-caps">How many</span>
              <input type="number" min={1} value={count} onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))} />
            </label>
            <button
              onClick={() => {
                const t = bestiary.find((b) => b.id === pick);
                if (t) add(t, count);
              }}
            >
              Add
            </button>
          </div>
        ) : (
          <p className="make-hint">No bestiary loaded yet: describe the foe from its stat block below.</p>
        )}

        <details className="make-more">
          <summary>A foe from a stat block</summary>
          <div className="battle-custom">
            {(
              [
                ['name', 'Name', 'text'],
                ['level', 'Attribute level', 'number'],
                ['endurance', 'Endurance', 'number'],
                ['might', 'Might', 'number'],
                ['hate', 'Hate', 'number'],
                ['parry', 'Parry', 'number'],
                ['armour', 'Armour', 'number'],
                ['attack', 'Attack name', 'text'],
                ['rating', 'Attack rating', 'number'],
                ['damage', 'Damage', 'number'],
                ['injury', 'Injury', 'number'],
              ] as const
            ).map(([k, label, type]) => (
              <label key={k} className="make-field">
                <span className="label-caps">{label}</span>
                <input
                  type={type}
                  value={custom[k]}
                  onChange={(e) => setCustom({ ...custom, [k]: type === 'number' ? Number(e.target.value) : e.target.value })}
                />
              </label>
            ))}
          </div>
          <button
            disabled={!custom.name.trim()}
            onClick={() =>
              add(
                {
                  id: 'custom',
                  name: custom.name.trim(),
                  attributeLevel: custom.level,
                  endurance: custom.endurance,
                  might: custom.might,
                  hate: custom.hate,
                  parry: custom.parry,
                  armour: custom.armour,
                  attacks: custom.attack.trim() ? [{ name: custom.attack.trim(), rating: custom.rating, damage: custom.damage, injury: custom.injury, special: '' }] : [],
                  fellAbilities: '',
                  sourceReference: '',
                },
                1,
              )
            }
          >
            Add this foe
          </button>
        </details>

        {foes.length > 0 && (
          <ul className="battle-roster">
            {foes.map((f) => (
              <li key={f.id}>
                {f.name}
                <button className="ghost" aria-label={`Remove ${f.name}`} onClick={() => setFoes((x) => x.filter((y) => y.id !== f.id))}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}

        <label className="make-field">
          <span className="label-caps">Opening volleys</span>
          <input type="number" min={0} max={4} value={volleys} onChange={(e) => setVolleys(Math.max(0, Number(e.target.value) || 0))} />
        </label>
        <p className="make-hint">
          Before the lines meet, each side usually gets one volley of arrows or thrown spears; more if they start far apart, none if
          the fight begins hand to hand.
        </p>

        <button
          className="primary"
          disabled={foes.length === 0}
          onClick={() =>
            onBegin(
              createCombat({
                name: name.trim() || 'A fight',
                heroIds: chronicle.company.map((h) => h.id),
                foes,
                openingVolleys: volleys,
              }),
            )
          }
        >
          Begin the fight
        </button>
      </div>
    </section>
  );
}

