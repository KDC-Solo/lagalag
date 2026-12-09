import { useState } from 'react';
import { DiceGroup, FeatChip, SuccessChip } from './DieChips.tsx';
import {
  describeRollRequirement,
  successChance,
  resolveSkillRoll,
  rollFeatDie,
  rollSuccessDie,
  type FavourMode,
  type FeatDieFace,
  type RollRequirement,
  type SkillRollResult,
  type SuccessDieFace,
} from '../engine/dice.ts';
import { deriveHeroStates } from '../engine/hero.ts';
import { skillAttribute } from '../data/skills.ts';
import type { DiceInputMode, Hero } from '../engine/types.ts';
import { DiceQualityControl, DiceTray, useDice3d } from './DiceTray.tsx';
import { faceArt, featFaceKey, successFaceKey, type DicePack } from '../engine/dicePack.ts';

type AttributeName = keyof Hero['attributes'];
import { FeatDiePicker, SuccessDiePicker } from './DicePickers.tsx';

interface Props {
  hero: Hero;
  companySize: number;
  diceInputMode: DiceInputMode;
  onResolved: (params: {
    skillName: string;
    result: SkillRollResult;
    inputMode: DiceInputMode;
  }) => void;
  /** Used by JourneyRunner to pre-fill the event's called-for skill and the
   * land-danger-derived favour (Strider Mode p.17) — still user-overridable (N7). */
  initialSkillName?: string;
  initialFavourMode?: FavourMode;
  /** Combat (F5.8): roll on a different rank pool than hero.skills — e.g.
   * combat proficiencies for an attack. Defaults to hero.skills. */
  skillOptions?: Record<string, number>;
  /** Label for the rank-pool select — "Proficiency" in combat. */
  skillLabel?: string;
  /** Pre-fills the Target Number override — e.g. a stance TN (F5.1). The
   * player can still edit or clear it (F5.7/N7). */
  initialTargetNumber?: number;
  /** Success-dice adjustment from circumstances — e.g. Skirmish stance's
   * lost (1d) on ranged attacks (Strider Mode p.15). */
  successDiceDelta?: number;
  /** F7.4 — the player's own face art for the tap-selection dice. Purely
   * decorative; null (the default) draws plain numerals. */
  /** The Attribute to roll against when the skill doesn't decide it
   * (a Shadow test: Valour uses Heart, Wisdom uses Wits). */
  initialAttribute?: AttributeName;
  /** The story acts on this roll: once rolled, it can't be rolled again. */
  oneShot?: boolean;
  dicePack?: DicePack | null;
}

type Phase =
  | { kind: 'setup' }
  | { kind: 'collecting'; requirement: RollRequirement; featDice: FeatDieFace[]; successDice: SuccessDieFace[] }
  | { kind: 'resolved'; result: SkillRollResult; skillName: string };

export function RollPanel({
  hero,
  companySize,
  diceInputMode,
  onResolved,
  initialSkillName,
  initialFavourMode,
  skillOptions,
  skillLabel,
  initialTargetNumber,
  successDiceDelta,
  dicePack = null,
  initialAttribute,
  oneShot = false,
}: Props) {
  const rankPool = skillOptions ?? hero.skills;
  const [skillName, setSkillName] = useState<string>(
    initialSkillName && initialSkillName in rankPool
      ? initialSkillName
      : (Object.keys(rankPool)[0] ?? ''),
  );
  const [chosenAttribute, setAttribute] = useState<AttributeName | null>(null);
  /** Each common skill is rolled against one Attribute (core p.60-61), and
   * attacks against Strength (p.29); the player can still pick another,
   * which then sticks for this panel. */
  const attribute: AttributeName =
    chosenAttribute ?? initialAttribute ?? skillAttribute(skillName) ?? (skillOptions ? 'strength' : 'heart');
  const [favourMode, setFavourMode] = useState<FavourMode>(initialFavourMode ?? 'normal');
  /** A Favoured skill rolls two Feat dice and keeps the better. The
   * hero's sheet already records which are Favoured, so the roll starts
   * there instead of making the player remember every time — still
   * overridable, since circumstances change favour too. */
  const isFavouredSkill = (hero.favouredSkills ?? []).includes(skillName);
  const [favourTouched, setFavourTouched] = useState(false);
  const effectiveFavour: FavourMode =
    favourTouched || initialFavourMode ? favourMode : isFavouredSkill ? 'favoured' : favourMode;
  const [hopeSpent, setHopeSpent] = useState(false);
  /** A Distinctive Feature fits the roll: Hope buys two dice, not one. */
  const [inspired, setInspired] = useState(false);
  const hopeDice = hopeSpent ? (inspired ? 2 : 1) : 0;
  /** N7/F5.7 — every computed value is overridable; blank = computed TN. */
  const [tnOverride, setTnOverride] = useState<string>(
    initialTargetNumber !== undefined ? String(initialTargetNumber) : '',
  );
  const [phase, setPhase] = useState<Phase>({ kind: 'setup' });
  // Phase 7 — optional polish; every path below still works with it off.
  const dice3d = useDice3d();

  const { weary, miserable } = deriveHeroStates(hero);
  const skillRank = rankPool[skillName] ?? 0;
  const attributeValue = hero.attributes[attribute];

  /** The roll as it stands, with this many dice bought by Hope. */
  function requirementWith(extraDice: number): RollRequirement {
    const tn = tnOverride.trim() === '' ? undefined : Number(tnOverride);
    return describeRollRequirement({
      skillRank,
      attributeValue,
      targetNumberModifier: hero.targetNumberModifiers?.[attribute],
      companySize,
      favourMode: effectiveFavour,
      weary,
      successDiceDelta: (successDiceDelta ?? 0) + extraDice,
      targetNumberOverride: tn !== undefined && Number.isFinite(tn) ? tn : undefined,
    });
  }

  function beginRoll() {
    void dice3d.clear(); // sweep the last throw off the table first
    const requirement = requirementWith(hopeDice);

    if (diceInputMode === 'app-rolls') {
      // F7.1 — when 3D is on, the faces come from the simulation; a null
      // result (off, still loading, failed, or skipped) falls back to the
      // numeric roll, so this path never depends on the module (F7.2).
      void dice3d.roll(requirement.featDiceCount, requirement.successDiceCount).then((simulated) => {
        const featDice =
          simulated?.featDice ?? Array.from({ length: requirement.featDiceCount }, rollFeatDie);
        const successDice =
          simulated?.successDice ?? Array.from({ length: requirement.successDiceCount }, rollSuccessDie);
        finish(requirement, featDice, successDice);
      });
      return;
    }

    // hybrid: engine pre-rolls the Success pool, player only taps the Feat
    // die. F7.7 — nothing is thrown in 3D here; the Feat die the player
    // taps is theirs, and the Success pool resolves numerically.
    const successDice =
      diceInputMode === 'hybrid'
        ? Array.from({ length: requirement.successDiceCount }, rollSuccessDie)
        : [];
    setPhase({ kind: 'collecting', requirement, featDice: [], successDice });
  }

  function finish(requirement: RollRequirement, featDice: FeatDieFace[], successDice: SuccessDieFace[]) {
    const result = resolveSkillRoll({
      featDice,
      favourMode: effectiveFavour,
      successDice,
      targetNumber: requirement.targetNumber,
      weary,
      miserable,
      hopeSpent,
    });
    setPhase({ kind: 'resolved', result, skillName });
    onResolved({ skillName, result, inputMode: diceInputMode });
  }

  // Faces the player taps are only gathered here: nothing is recorded until
  // they have seen them all and pressed Record (audit of 85668c8, P0-03: the
  // last tap used to commit at once, so a mis-tap moved the story on).
  function addFeatDie(face: FeatDieFace) {
    if (phase.kind !== 'collecting' || phase.featDice.length >= phase.requirement.featDiceCount) return;
    setPhase({ ...phase, featDice: [...phase.featDice, face] });
  }

  function addSuccessDie(face: SuccessDieFace) {
    if (phase.kind !== 'collecting' || phase.successDice.length >= phase.requirement.successDiceCount) return;
    setPhase({ ...phase, successDice: [...phase.successDice, face] });
  }

  /** Take back a die the player entered; the app's own dice (hybrid) stay as rolled. */
  function takeBack(kind: 'feat' | 'success', index: number) {
    if (phase.kind !== 'collecting') return;
    if (kind === 'feat') setPhase({ ...phase, featDice: phase.featDice.filter((_, i) => i !== index) });
    else setPhase({ ...phase, successDice: phase.successDice.filter((_, i) => i !== index) });
  }

  function clearEntered() {
    if (phase.kind !== 'collecting') return;
    setPhase({ ...phase, featDice: [], successDice: diceInputMode === 'hybrid' ? phase.successDice : [] });
  }

  function reset() {
    setPhase({ kind: 'setup' });
  }

  return (
    <section className="roll-panel roll-panel-main">
      <h3>Roll for {hero.name}</h3>

      {/* Mounted for the panel's whole life, not just the setup phase: the
          simulation initialises against this container once and keeps
          rendering into it while the dice tumble (the phase flips to
          'resolved' as soon as faces are read). Collapsed to zero height
          when idle, so an off/absent 3D module costs no layout. */}
      <DiceTray enabled={dice3d.quality !== 'off'} rolling={dice3d.rolling} onSkip={dice3d.skip} />

      {phase.kind === 'setup' && (
        <>
          {/* The three the player actually changes per roll, on one row.
              Everything else is an override and lives under Options — a
              roll happens dozens of times a session and shouldn't mean
              scrolling past five full-width selects to reach the button. */}
          <div className="roll-fields">
            <label>
              {skillLabel ?? 'Skill'}
              <select value={skillName} onChange={(e) => setSkillName(e.target.value)}>
                {Object.keys(rankPool).map((s) => (
                  <option key={s} value={s}>
                    {s} (rank {rankPool[s]})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Attribute
              <select value={attribute} onChange={(e) => setAttribute(e.target.value as AttributeName)}>
                <option value="strength">Strength {hero.attributes.strength}</option>
                <option value="heart">Heart {hero.attributes.heart}</option>
                <option value="wits">Wits {hero.attributes.wits}</option>
              </select>
            </label>
            <label>
              Favour{isFavouredSkill && !favourTouched ? ' (favoured skill)' : ''}
              <select
                value={effectiveFavour}
                onChange={(e) => {
                  setFavourTouched(true);
                  setFavourMode(e.target.value as FavourMode);
                }}
              >
                <option value="normal">Normal</option>
                <option value="favoured">Favoured</option>
                <option value="ill-favoured">Ill-favoured</option>
              </select>
            </label>
          </div>

          <RollOdds
            req={requirementWith(hopeDice)}
            withoutHope={hopeSpent ? requirementWith(0) : null}
            withHope={!hopeSpent && hero.resources.hope > 0 ? requirementWith(inspired ? 2 : 1) : null}
            miserable={miserable}
          />

          <label className="hope-toggle">
            <input
              type="checkbox"
              checked={hopeSpent}
              disabled={hero.resources.hope <= 0}
              onChange={(e) => setHopeSpent(e.target.checked)}
            />
            Spend 1 Hope for an extra Success die ({hero.resources.hope} left)
          </label>
          {hopeSpent && (
            <label className="hope-toggle">
              <input type="checkbox" checked={inspired} onChange={(e) => setInspired(e.target.checked)} />
              Inspired: one of your Distinctive Features fits this roll, so Hope buys two dice
            </label>
          )}
          {miserable && <p role="status">Miserable — an Eye on the Feat die means failure, whatever the total.</p>}

          {weary && <p role="status">Weary — Success dice showing 1–3 will count as zero.</p>}
          {(successDiceDelta ?? 0) !== 0 && (
            <p role="status">
              {(successDiceDelta ?? 0) > 0 ? '+' : ''}
              {successDiceDelta} Success {Math.abs(successDiceDelta ?? 0) === 1 ? 'die' : 'dice'} from
              circumstances.
            </p>
          )}

          <button className="primary big roll-cta" onClick={beginRoll} disabled={dice3d.rolling}>
            🎲 Roll
          </button>

          {/* A newcomer meets Feat die, Favour, TN and "sixes" with no
              way to find out what any of them mean. This is the cheapest
              possible answer: plain English, folded away once known. */}
          <details className="roll-options">
            <summary>What do these mean?</summary>
            <dl className="glossary">
              <dt>Skill</dt>
              <dd>What your hero is attempting. Its rank is how many six-sided dice you roll.</dd>
              <dt>Attribute</dt>
              <dd>Strength, Heart or Wits — whichever suits the attempt. It sets the number you need to beat.</dd>
              <dt>Favour</dt>
              <dd>
                Favoured rolls two Feat dice and keeps the better; Ill-favoured keeps the worse. Normal
                rolls one.
              </dd>
              <dt>Feat die</dt>
              <dd>
                The twelve-sided die. Two faces are special: the rune is an automatic success, the Eye is
                the worst result there is.
              </dd>
              <dt>Target Number</dt>
              <dd>What your total must reach to succeed. Leave the override blank and it's worked out for you.</dd>
              <dt>Sixes</dt>
              <dd>Each six is a stronger success — two make it a great success, three extraordinary.</dd>
            </dl>
          </details>

          <details className="roll-options">
            <summary>Options</summary>
            <label>
              Target number (blank = computed)
              <input type="number" value={tnOverride} onChange={(e) => setTnOverride(e.target.value)} />
            </label>
            {diceInputMode === 'app-rolls' && (
              <DiceQualityControl quality={dice3d.quality} onChange={dice3d.changeQuality} />
            )}
          </details>
        </>
      )}

      {phase.kind === 'collecting' && (
        <>
          {/* F1.11 — the requirement, stated unambiguously before input. */}
          <p>
            {(() => {
              const req = phase.requirement;
              const feat = `${req.featDiceCount} Feat ${req.featDiceCount === 1 ? 'die' : 'dice'}`;
              const success =
                diceInputMode === 'hybrid'
                  ? 'the app rolls the Success dice'
                  : `${req.successDiceCount} Success ${req.successDiceCount === 1 ? 'die' : 'dice'}`;
              return `Roll ${feat} and ${success}. Target Number ${req.targetNumber}.`;
            })()}
            {phase.requirement.favourMode !== 'normal' && ` (${phase.requirement.favourMode})`}
          </p>
          <EnteredDice
            phase={phase}
            appRolledSuccess={diceInputMode === 'hybrid'}
            dicePack={dicePack}
            onTakeBack={takeBack}
          />
          {phase.featDice.length < phase.requirement.featDiceCount && (
            <FeatDiePicker
              label={`Feat die ${phase.featDice.length + 1}`}
              onSelect={addFeatDie}
              dicePack={dicePack}
            />
          )}
          {diceInputMode === 'player-rolls' &&
            phase.featDice.length >= phase.requirement.featDiceCount &&
            phase.successDice.length < phase.requirement.successDiceCount && (
              <SuccessDiePicker
                index={phase.successDice.length}
                onSelect={addSuccessDie}
                dicePack={dicePack}
              />
            )}
          {collectingComplete(phase) && (() => {
            const preview = resolveSkillRoll({
              featDice: phase.featDice,
              favourMode: effectiveFavour,
              successDice: phase.successDice,
              targetNumber: phase.requirement.targetNumber,
              weary,
              miserable,
              hopeSpent,
            });
            return (
              <p className="roll-preview" aria-live="polite">
                That reads as{' '}
                <b>{preview.success ? DEGREE_LABEL[preview.degreeOfSuccess] ?? 'Success' : 'Failure'}</b>: {preview.total} against
                TN {preview.targetNumber}
                {preview.rune ? ', and the rune is a success whatever the total' : ''}. Tap a die above to take it back if it is
                wrong.
              </p>
            );
          })()}
          <div className="toolbar">
            {collectingComplete(phase) && (
              <button className="primary" onClick={() => finish(phase.requirement, phase.featDice, phase.successDice)} autoFocus>
                Record this roll
              </button>
            )}
            {(phase.featDice.length > 0 || (diceInputMode !== 'hybrid' && phase.successDice.length > 0)) && (
              <button className="ghost" onClick={clearEntered}>
                Clear the dice
              </button>
            )}
            <button className="ghost" onClick={reset}>
              Cancel this roll
            </button>
          </div>
        </>
      )}

      {phase.kind === 'resolved' && (
        <RollResult result={phase.result} skillName={phase.skillName} dicePack={dicePack} onReset={oneShot ? undefined : reset} />
      )}
    </section>
  );
}

type Collecting = Extract<Phase, { kind: 'collecting' }>;

function collectingComplete(phase: Collecting): boolean {
  return phase.featDice.length >= phase.requirement.featDiceCount && phase.successDice.length >= phase.requirement.successDiceCount;
}

/**
 * The dice entered so far, in order: the player's own are buttons that take
 * the die back, the app's (the Success dice in hybrid) are shown as rolled.
 */
function EnteredDice({
  phase,
  appRolledSuccess,
  dicePack,
  onTakeBack,
}: {
  phase: Collecting;
  appRolledSuccess: boolean;
  dicePack: DicePack | null;
  onTakeBack: (kind: 'feat' | 'success', index: number) => void;
}) {
  if (phase.featDice.length === 0 && phase.successDice.length === 0) return null;
  const featName = (f: FeatDieFace) => (f === 'eye' ? 'Eye' : f === 'rune' ? 'Rune' : String(f));
  return (
    <div className="roll-dice roll-entered" aria-label="Dice entered so far">
      {phase.featDice.length > 0 && (
        <DiceGroup label={phase.featDice.length === 1 ? 'Feat die' : 'Feat dice'}>
          {phase.featDice.map((f, i) => (
            <button key={i} className="die-take" aria-label={`Take back Feat die ${featName(f)}`} onClick={() => onTakeBack('feat', i)}>
              <FeatChip face={f} art={faceArt(dicePack, featFaceKey(f))} />
            </button>
          ))}
        </DiceGroup>
      )}
      {phase.successDice.length > 0 && (
        <DiceGroup label={appRolledSuccess ? 'Success dice, rolled by the app' : phase.successDice.length === 1 ? 'Success die' : 'Success dice'}>
          {phase.successDice.map((f, i) =>
            appRolledSuccess ? (
              <SuccessChip key={i} face={f} art={faceArt(dicePack, successFaceKey(f))} />
            ) : (
              <button key={i} className="die-take" aria-label={`Take back Success die ${f}`} onClick={() => onTakeBack('success', i)}>
                <SuccessChip face={f} art={faceArt(dicePack, successFaceKey(f))} />
              </button>
            ),
          )}
        </DiceGroup>
      )}
    </div>
  );
}

const DEGREE_LABEL: Record<string, string> = {
  success: 'Success',
  great: 'Great success',
  extraordinary: 'Extraordinary success',
};

/**
 * The result of a roll is the thing a player sees more than any other
 * screen in the app, so it gets the weight: the dice that produced it,
 * the verdict, and the arithmetic — in that order of prominence. The old
 * version was one sentence of prose, which made the app's central moment
 * feel like a status bar.
 */
function RollResult({
  result,
  skillName,
  dicePack,
  onReset,
}: {
  result: SkillRollResult;
  skillName: string;
  dicePack: DicePack | null;
  /** Omitted for a one-off roll the story acts on: no re-rolling it. */
  onReset?: () => void;
}) {
  const verdict = result.success ? DEGREE_LABEL[result.degreeOfSuccess] ?? 'Success' : 'Failure';
  const featArt = faceArt(dicePack, featFaceKey(result.featDieUsed));

  return (
    <div className={`roll-result ${result.success ? 'is-success' : 'is-failure'}`} role="status">
      <div className="roll-dice">
        <DiceGroup label="Feat die (d12)">
          <FeatChip face={result.featDieUsed} art={featArt} />
        </DiceGroup>
        {result.successDiceRolled.length > 0 && (
          <DiceGroup label={result.successDiceRolled.length === 1 ? 'Success die (d6)' : 'Success dice (d6)'}>
            {result.successDiceRolled.map((face, i) => (
              // Weary turns 1-3 into zeros (F1.15) — show which dice were lost.
              <SuccessChip
                key={i}
                face={face}
                negated={result.effectiveSuccessValues[i] === 0}
                art={faceArt(dicePack, successFaceKey(face))}
              />
            ))}
          </DiceGroup>
        )}
      </div>

      <p className="roll-verdict">{verdict}</p>
      <p className="roll-math">
        {skillName} · total {result.total} vs TN {result.targetNumber}
        {result.sixCount > 0 && ` · ${result.sixCount} ${result.sixCount === 1 ? 'six' : 'sixes'}`}
      </p>

      {result.rune && <p className="roll-flag good">Gandalf rune — automatic success.</p>}
      {result.eye && <p className="roll-flag bad">Eye of Sauron — a consequence for the story.</p>}

      {onReset && (
        <button className="primary" onClick={onReset} autoFocus>
          Roll again
        </button>
      )}
    </div>
  );
}

const pct = (p: number) => (p > 0 && p < 0.01 ? '<1%' : p > 0.99 && p < 1 ? '>99%' : `${Math.round(p * 100)}%`);
const dice = (n: number, what: string) => `${n} ${what} ${n === 1 ? 'die' : 'dice'}`;

/**
 * What the roll needs and how likely it is, before anything is thrown — so
 * the player can decide whether this is the moment for Hope.
 */
function RollOdds({
  req,
  withHope,
  withoutHope,
  miserable,
}: {
  req: RollRequirement;
  withHope: RollRequirement | null;
  withoutHope: RollRequirement | null;
  miserable: boolean;
}) {
  const chance = successChance(req, miserable);
  return (
    <div className="roll-odds" aria-live="polite">
      <p className="roll-odds-need">
        Need <b>{req.targetNumber}</b> or more
        <span className="roll-odds-sep"> · </span>
        roll {dice(req.featDiceCount, 'Feat')}
        {req.featDiceCount === 2 && (req.favourMode === 'ill-favoured' ? ' (keep the worse)' : ' (keep the better)')} +{' '}
        {dice(req.successDiceCount, 'Success')}
      </p>
      <p className="roll-odds-chance">
        <span className="roll-odds-meter" aria-hidden="true">
          <span style={{ width: `${chance * 100}%` }} />
        </span>
        <b>{pct(chance)}</b> chance of success
        {withoutHope && <span className="roll-odds-alt"> (without Hope: {pct(successChance(withoutHope, miserable))})</span>}
        {withHope && (
          <span className="roll-odds-alt">
            {' '}
            · with Hope ({dice(withHope.successDiceCount, 'Success')}): {pct(successChance(withHope, miserable))}
          </span>
        )}
      </p>
    </div>
  );
}
