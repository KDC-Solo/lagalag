import { useRef, useState } from 'react';
import type { AttributeSet, Calling, Culture, RuleText } from '../engine/culture.ts';
import { deriveEndurance, deriveHope, deriveParry } from '../engine/culture.ts';
import { pointsSpent, variantAllows, type CreationRules, type HeroVariant } from '../engine/creation.ts';
import type { Armour, Weapon } from '../engine/gear.ts';
import { createHeroFromChoices, finalAttributes, type AttributeKey } from '../engine/hero.ts';
import { rollSuccessDie, targetNumber } from '../engine/dice.ts';
import type { Hero } from '../engine/types.ts';
import { HeroSheet } from './HeroSheet.tsx';
import { PortraitError, readPortrait } from './portraitImage.ts';
import { PreviousExperienceStep } from './PreviousExperienceStep.tsx';
import { NO_GEAR, resolveGear, StartingGearStep, type GearChoices } from './StartingGearStep.tsx';
import {
  NO_VIRTUES_REWARDS,
  resolveVirtuesRewards,
  VirtuesRewardsStep,
  virtuesRewardsDone,
  type VirtueRewardChoices,
} from './VirtuesRewardsStep.tsx';

interface Props {
  cultures: Culture[];
  callings: Calling[];
  /** Rules not tied to one culture (Previous Experience, gear by Standard
   * of Living, feature descriptions). Null when no pack carried them —
   * the steps they drive are then skipped. */
  creationRules: CreationRules | null;
  heroVariants: HeroVariant[];
  weaponLibrary: Weapon[];
  armourLibrary: Armour[];
  /** How many heroes the company will have once this one joins — the
   * Target Number shown depends on it (solo play lowers it). */
  companySize: number;
  onCreate: (hero: Hero) => void;
  onCancel: () => void;
  /** Lets the empty state load a pack in place instead of sending the
   * player off to find an import button. */
  onImportPacks?: (files: File[]) => void;
}

/**
 * F1.1 — making a hero, in the order the core rules print the steps:
 * culture (with its blessing), attributes, derived stats, skills and
 * combat proficiencies, distinctive features, name and age; then the
 * calling, Previous Experience and starting gear. Each step is a folio
 * that explains the idea it asks about in plain words (N9: usable by
 * someone who owns the books but hasn't read them) and keeps its answer
 * in the summary once done, so the hero assembles in front of the player.
 *
 * Everything comes from data the player imported from their own
 * rulebooks (C1 — the app ships none).
 */

type Stage =
  | 'culture'
  | 'attributes'
  | 'skills'
  | 'combat'
  | 'features'
  | 'name'
  | 'calling'
  | 'experience'
  | 'gear'
  | 'virtues';

const ATTRIBUTES: { key: AttributeKey; label: string; what: string }[] = [
  { key: 'strength', label: 'Strength', what: 'body: toughness, speed, force' },
  { key: 'heart', label: 'Heart', what: 'spirit: courage, warmth, drive' },
  { key: 'wits', label: 'Wits', what: 'mind: cleverness, alertness, sense' },
];

export function CharacterCreation({
  cultures,
  callings,
  creationRules,
  heroVariants,
  weaponLibrary,
  armourLibrary,
  companySize,
  onCreate,
  onCancel,
  onImportPacks,
}: Props) {
  const [cultureId, setCultureId] = useState('');
  const [variantId, setVariantId] = useState<string | null>(null);
  const [setIndex, setSetIndex] = useState<number | null>(null);
  const [bonusAttribute, setBonusAttribute] = useState<AttributeKey | null>(null);
  const [cultureFavoured, setCultureFavoured] = useState<string | null>(null);
  const [extraFavoured, setExtraFavoured] = useState<string[]>([]);
  const [profPicks, setProfPicks] = useState<(string | null)[]>([]);
  const [features, setFeatures] = useState<string[]>([]);
  const [givenName, setGivenName] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [portrait, setPortrait] = useState('');
  const [portraitError, setPortraitError] = useState('');
  const portraitInput = useRef<HTMLInputElement>(null);
  const [callingIds, setCallingIds] = useState<string[]>([]);
  const [callingFavoured, setCallingFavoured] = useState<Record<string, string[]>>({});
  const [featureChoices, setFeatureChoices] = useState<Record<string, string>>({});
  /** Final ranks after Previous Experience; null = untouched (the base). */
  const [peSkills, setPeSkills] = useState<Record<string, number> | null>(null);
  const [peProfs, setPeProfs] = useState<Record<string, number> | null>(null);
  const [peFinished, setPeFinished] = useState(false);
  const [gear, setGear] = useState<GearChoices>(NO_GEAR);
  const [gearFinished, setGearFinished] = useState(false);
  const [virtuesRewards, setVirtuesRewards] = useState<VirtueRewardChoices>(NO_VIRTUES_REWARDS);
  const [openFolio, setOpenFolio] = useState<Stage | null>('culture');
  // On a phone the sheet is a page of its own, opened from the tablet.
  const [sheetOpen, setSheetOpen] = useState(false);

  const culture = cultures.find((c) => c.id === cultureId) ?? null;
  const variants = culture ? heroVariants.filter((v) => variantAllows(v, culture.name)) : [];
  const variant = variants.find((v) => v.id === variantId) ?? null;
  const chosenCallings = callingIds
    .map((id) => callings.find((c) => c.id === id))
    .filter((c): c is Calling => !!c);
  const attributeSet: AttributeSet | null =
    culture && setIndex !== null ? (culture.attributeSets[setIndex] ?? null) : null;

  if (cultures.length === 0) {
    return (
      <section className="make">
        <header className="make-head">
          <h2 className="make-title">Make a hero</h2>
        </header>
        <p className="make-teach">
          In <i>The One Ring</i> every hero starts with a <b>Heroic Culture</b>: the folk they grew up
          among. Lagalag can't include the book's cultures (they're the publisher's text), so it reads
          them from a <b>culture pack</b>, a file made from your own copy of the books.
        </p>
        {onImportPacks && <PackPicker onImportPacks={onImportPacks} />}
        <div className="make-actions">
          <button onClick={onCancel}>Back</button>
        </div>
      </section>
    );
  }

  // ── What each step needs ──────────────────────────────────────────
  const bonusPoints = culture?.bonusAttributePoints ?? 0;
  const featureCount = culture?.distinctiveFeatureCount ?? 2;
  const profGroups = culture?.combatProficiencies ?? [];
  const callingsNeeded = callings.length === 0 ? 0 : Math.min(variant?.callingCount ?? 1, callings.length);
  const extraFavouredCount = variant?.extraFavouredSkills ?? 0;
  const attrs = culture && attributeSet ? finalAttributes(culture, attributeSet, bonusAttribute) : null;
  const featureText = new Map((creationRules?.distinctiveFeatures ?? []).map((f) => [f.name.toLowerCase(), f.text]));

  // Ranks before and after Previous Experience.
  const baseSkills = culture ? { ...culture.skills } : {};
  const baseProfs: Record<string, number> = {};
  for (const family of creationRules?.proficiencies ?? []) baseProfs[family] = 0;
  profGroups.forEach((g, i) => {
    const pick = profPicks[i]?.trim();
    if (pick) baseProfs[pick] = Math.max(baseProfs[pick] ?? 0, g.rank);
  });
  const finalSkills = peSkills ?? baseSkills;
  const finalProfs = peProfs ?? baseProfs;
  const pe = creationRules?.previousExperience ?? null;
  // A lone hero has more to draw on (Strider Mode p.4); a variant's own
  // number (an Elf-lord's) takes precedence.
  const pePoints = variant?.previousExperiencePoints ?? (companySize === 1 ? pe?.soloPoints : undefined) ?? pe?.points ?? 0;
  const peLeft = pe
    ? pePoints - pointsSpent(pe.skillCosts, baseSkills, finalSkills) - pointsSpent(pe.proficiencyCosts, baseProfs, finalProfs)
    : 0;
  const hasGearStep = !!creationRules || weaponLibrary.length > 0 || armourLibrary.length > 0;
  const wisdom = variant?.wisdom ?? 1;
  const hasVirtueStep =
    !!creationRules && (creationRules.startingVirtues.length > 0 || creationRules.startingRewards.length > 0);
  const carried = culture ? resolveGear(gear, culture, creationRules, weaponLibrary, armourLibrary) : null;

  const callingDone = (c: Calling) =>
    (callingFavoured[c.id] ?? []).length >= Math.min(c.favouredSkillCount, c.favouredSkillChoices.length) &&
    (c.additionalFeature.choices.length === 0 || !!featureChoices[c.id]);

  const done: Record<Stage, boolean> = {
    culture: !!culture,
    attributes: !!attributeSet && (bonusPoints === 0 || bonusAttribute !== null),
    skills:
      !!culture &&
      (culture.favouredSkillChoices.length === 0 || cultureFavoured !== null) &&
      extraFavoured.length >= extraFavouredCount,
    combat: !!culture && profGroups.every((_, i) => !!profPicks[i]),
    features:
      !!culture &&
      (culture.distinctiveFeatures.length === 0 ||
        features.length >= Math.min(featureCount, culture.distinctiveFeatures.length)),
    name: !!name.trim(),
    calling: chosenCallings.length >= callingsNeeded && chosenCallings.every(callingDone),
    experience: !pe || peLeft === 0 || peFinished,
    // Gear is the player's to skip: a hero can set out with nothing.
    gear: !hasGearStep || gearFinished,
    virtues:
      !hasVirtueStep ||
      (!!culture && !!creationRules && virtuesRewardsDone(virtuesRewards, creationRules, culture, variant, wisdom)),
  };
  const order: Stage[] = (
    ['culture', 'attributes', 'skills', 'combat', 'features', 'name', 'calling', 'experience', 'gear', 'virtues'] as Stage[]
  ).filter(
    (s) =>
      (s !== 'combat' || profGroups.length > 0 || !culture) &&
      (s !== 'calling' || callings.length > 0) &&
      (s !== 'experience' || !!pe) &&
      (s !== 'gear' || hasGearStep) &&
      (s !== 'virtues' || hasVirtueStep),
  );
  const firstUndone = order.find((s) => !done[s]) ?? null;
  const num = (s: Stage) => String(order.indexOf(s) + 1);

  function next(stage: Stage) {
    const i = order.indexOf(stage);
    const after = order.slice(i + 1).find((s) => !done[s]) ?? order[i + 1] ?? null;
    setOpenFolio(after);
  }
  const fold = (s: Stage) => () => setOpenFolio(openFolio === s ? null : s);

  function resetExperience() {
    setPeSkills(null);
    setPeProfs(null);
    setPeFinished(false);
  }

  function chooseCulture(id: string) {
    if (id === cultureId) return;
    setCultureId(id);
    // Everything downstream came from the old culture's lists.
    setVariantId(null);
    setSetIndex(null);
    setBonusAttribute(null);
    setCultureFavoured(null);
    setExtraFavoured([]);
    setProfPicks([]);
    setFeatures([]);
    setGivenName('');
    setFamilyName('');
    setCallingIds([]);
    resetExperience();
    setGear(NO_GEAR);
    setGearFinished(false);
    setVirtuesRewards(NO_VIRTUES_REWARDS);
  }

  function chooseVariant(id: string | null) {
    setVariantId(id);
    setVirtuesRewards(NO_VIRTUES_REWARDS);
    setExtraFavoured([]);
    setCallingIds((ids) => ids.slice(0, 1));
    resetExperience();
  }

  function toggleCalling(id: string) {
    setCallingIds((ids) => {
      if (ids.includes(id)) return ids.filter((x) => x !== id);
      if (callingsNeeded <= 1) return [id];
      return ids.length >= callingsNeeded ? [...ids.slice(1), id] : [...ids, id];
    });
  }

  function rollAttributes() {
    if (!culture) return;
    const roll = rollSuccessDie();
    const i = culture.attributeSets.findIndex((s) => s.roll === roll);
    setSetIndex(i === -1 ? 0 : i);
  }

  function toggle(list: string[], value: string, max: number): string[] {
    if (list.includes(value)) return list.filter((v) => v !== value);
    if (list.length >= max) return [...list.slice(1), value];
    return [...list, value];
  }

  function pickName(value: string, family: boolean) {
    const g = family ? givenName : value;
    const f = family ? value : familyName;
    if (family) setFamilyName(value);
    else setGivenName(value);
    setName([g, f].filter(Boolean).join(' '));
  }

  /** The hero the choices so far add up to: the same build "Take to the
   * road" makes, so the sheet beside the steps is the sheet you'll get. */
  function buildHero(heroName: string): Hero | null {
    if (!culture || !attributeSet) return null;
    const parsedAge = Number.parseInt(age, 10);
    const packed = resolveGear(gear, culture, creationRules, weaponLibrary, armourLibrary);
    const upgraded = creationRules
      ? resolveVirtuesRewards(virtuesRewards, creationRules, culture, packed.weapons, packed.armour)
      : { virtues: [], rewards: [], weapons: packed.weapons, armour: packed.armour };
    const hero = createHeroFromChoices({
      name: heroName,
      culture,
      callings: chosenCallings,
      attributeSet,
      bonusAttribute,
      favouredSkills: [
        ...(cultureFavoured ? [cultureFavoured] : []),
        ...extraFavoured,
        ...chosenCallings.flatMap((c) => callingFavoured[c.id] ?? []),
      ],
      distinctiveFeatures: features,
      combatProficiencies: baseProfs,
      skillRanks: finalSkills,
      proficiencyRanks: finalProfs,
      additionalFeatureChoices: featureChoices,
      age: Number.isFinite(parsedAge) ? parsedAge : undefined,
      variant,
      gear: packed.gear,
      weapons: upgraded.weapons,
      armour: upgraded.armour,
      virtues: upgraded.virtues,
      rewards: upgraded.rewards,
    });
    return portrait ? { ...hero, portrait } : hero;
  }

  function submit() {
    if (!name.trim() || firstUndone) return;
    const hero = buildHero(name.trim());
    if (hero) onCreate(hero);
  }

  const draft = buildHero(name.trim() || 'Your hero');

  const soloTn = companySize === 1;
  const allFavoured = new Set([
    ...(cultureFavoured ? [cultureFavoured] : []),
    ...extraFavoured,
    ...chosenCallings.flatMap((c) => callingFavoured[c.id] ?? []),
  ]);

  return (
    <div className="make-desk">
      <section className="make">
        <header className="make-head">
          <h2 className="make-title">Make a hero</h2>
          <p className="make-sub">
            {order.length} steps, in the order your rulebook gives them. Each one explains itself; your
            sheet fills in as you go.
          </p>
        </header>

        {/* ── Heroic Culture ────────────────────────────────────────── */}
        <Folio
          n={num('culture')}
          label="Your people"
          open={openFolio === 'culture'}
          onToggle={fold('culture')}
          done={done.culture}
          summary={[culture?.name, variant?.name].filter(Boolean).join(' · ')}
        >
          <p className="make-teach">
            Your <b>Heroic Culture</b> is the folk you grew up among. It's the biggest choice you'll make:
            it sets what you're good at, how tough and hopeful you are, and gives you a{' '}
            <b>Cultural Blessing</b>, a special ability everyone of your people has. Pick the one that
            sounds most like the hero you imagine. You can read more about each before deciding.
          </p>
          <div className="make-choices">
            {cultures.map((c) => (
              <button
                key={c.id}
                className={c.id === cultureId ? 'choice is-chosen' : 'choice'}
                onClick={() => chooseCulture(c.id)}
                aria-pressed={c.id === cultureId}
              >
                <span className="choice-name">{c.name}</span>
                {c.summary && <span className="choice-blurb">{c.summary}</span>}
                <span className="choice-note">Blessing: {c.blessing.name}</span>
              </button>
            ))}
          </div>

          {culture && (
            <div className="make-detail">
              {culture.description && (
                <details className="make-more">
                  <summary>About the {culture.name}</summary>
                  {paragraphs(culture.description)}
                  {culture.characteristics && paragraphs(culture.characteristics)}
                </details>
              )}
              <Rule kicker="Cultural Blessing: every one of your people has this" rule={culture.blessing} />
              {culture.traits.map((t) => (
                <Rule key={t.name} kicker="Also true of your people" rule={t} />
              ))}
              <p className="make-hint-plain">
                <b>Standard of Living: {culture.standardOfLiving.tier}.</b> How well-off your folk are. It
                decides what gear and possessions you can start with.
                {culture.standardOfLiving.text && <> {culture.standardOfLiving.text}</>}
              </p>
              {culture.sourceReference && <p className="make-hint">From {culture.sourceReference}.</p>}

              {variants.length > 0 && (
                <div className="make-variant">
                  <span className="label-caps">A different kind of hero</span>
                  <p className="make-hint-plain">
                    Your books also let a {culture.name} hero be something rarer than a first-time
                    adventurer. It's optional, and much more powerful, so it suits playing alone when
                    you want an epic tale.
                  </p>
                  <div className="make-choices">
                    <button
                      className={!variant ? 'choice is-chosen' : 'choice'}
                      aria-pressed={!variant}
                      onClick={() => chooseVariant(null)}
                    >
                      <span className="choice-name">A usual hero</span>
                      <span className="choice-blurb">A starting adventurer, as the core rules make them.</span>
                    </button>
                    {variants.map((v) => (
                      <button
                        key={v.id}
                        className={variant?.id === v.id ? 'choice is-chosen' : 'choice'}
                        aria-pressed={variant?.id === v.id}
                        onClick={() => chooseVariant(v.id)}
                      >
                        <span className="choice-name">{v.name}</span>
                        {v.summary && <span className="choice-blurb">{v.summary}</span>}
                      </button>
                    ))}
                  </div>
                  {variant && (
                    <>
                      <p className="make-hint-plain">
                        <b>As {withArticle(variant.name)} you get:</b>{' '}
                        {[
                          variant.extraFavouredSkills > 0 &&
                            `${variant.extraFavouredSkills} extra Favoured skill of your choice`,
                          variant.callingCount > 1 && `${variant.callingCount} Callings instead of one`,
                          `${variant.previousExperiencePoints} Previous Experience points`,
                          `Valour and Wisdom ${variant.valour === variant.wisdom ? variant.valour : `${variant.valour} and ${variant.wisdom}`}`,
                          `${variant.startingVirtues} Virtues and ${variant.startingRewards} Rewards to choose`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        . Lagalag walks you through the first three; the rest are below and will be on
                        your sheet.
                      </p>
                      {variant.description && (
                        <details className="make-more">
                          <summary>About the {variant.name}</summary>
                          {paragraphs(variant.description)}
                        </details>
                      )}
                      <details className="make-more">
                        <summary>The {variant.name}'s special rules</summary>
                        {variant.rules.map((r) => (
                          <Rule key={r.name} kicker={variant.name} rule={r} />
                        ))}
                      </details>
                    </>
                  )}
                </div>
              )}

              <button className="make-next" onClick={() => next('culture')}>
                Then their measure →
              </button>
            </div>
          )}
        </Folio>

        {/* ── Attributes (and the derived stats they produce) ───────── */}
        <Folio
          n={num('attributes')}
          label="Strength, Heart, Wits"
          open={openFolio === 'attributes'}
          onToggle={fold('attributes')}
          done={done.attributes}
          summary={attrs ? `Strength ${attrs.strength} · Heart ${attrs.heart} · Wits ${attrs.wits}` : ''}
          disabled={!culture}
        >
          <p className="make-teach">
            Three numbers describe you. A higher number makes that kind of roll <b>easier</b>, because
            each sets a <b>Target Number (TN)</b>: the total your dice must reach.{' '}
            {soloTn ? (
              <>Playing alone, your TN is <b>18 minus</b> the number (in a group it's 20 minus).</>
            ) : (
              <>Your TN is <b>20 minus</b> the number.</>
            )}{' '}
            Your book gives six balanced rows for your people. Take whichever row you like, or roll a
            six-sided die and let fate choose.
          </p>
          <ul className="make-attr-key">
            {ATTRIBUTES.map((a) => (
              <li key={a.key}>
                <b>{a.label}</b>: {a.what}
              </li>
            ))}
          </ul>
          <div className="make-rows">
            {culture?.attributeSets.map((s, i) => (
              <button
                key={s.roll}
                className={i === setIndex ? 'choice is-chosen' : 'choice'}
                onClick={() => setSetIndex(i)}
                aria-pressed={i === setIndex}
                aria-label={`Row ${s.roll}: Strength ${s.strength}, Heart ${s.heart}, Wits ${s.wits}`}
              >
                <span className="choice-trio">
                  <b>{s.strength}</b>
                  <b>{s.heart}</b>
                  <b>{s.wits}</b>
                </span>
                <span className="choice-note">str · hrt · wit</span>
              </button>
            ))}
          </div>
          <button className="seal" onClick={rollAttributes} type="button">
            Roll
          </button>

          {culture && attributeSet && bonusPoints > 0 && (
            <div>
              <p className="make-hint-plain">
                <b>
                  Your blessing ({culture.blessing.name}) adds {bonusPoints} to one of these.
                </b>{' '}
                Which?
              </p>
              <div className="make-tags">
                {ATTRIBUTES.map((a) => (
                  <button
                    key={a.key}
                    className={bonusAttribute === a.key ? 'chip is-active' : 'chip'}
                    aria-pressed={bonusAttribute === a.key}
                    onClick={() => setBonusAttribute(a.key)}
                  >
                    +{bonusPoints} {a.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {culture && attrs && (
            <div className="make-derived">
              <p className="make-hint-plain">What these numbers give you. Lagalag works them out:</p>
              <dl>
                <dt>Target Numbers</dt>
                <dd>
                  Strength {targetNumber(attrs.strength, companySize)} · Heart{' '}
                  {targetNumber(attrs.heart, companySize)} · Wits {targetNumber(attrs.wits, companySize)}
                  <span> (lower is easier)</span>
                </dd>
                <dt>Endurance {deriveEndurance(culture, attrs.strength)}</dt>
                <dd>How much harm and exhaustion you can take before you collapse. Strength + {culture.derived.endurance}.</dd>
                <dt>Hope {deriveHope(culture, attrs.heart)}</dt>
                <dd>
                  Your inner fire. Spend a point to add a bonus die when a roll really matters; despair
                  (Shadow) eats away at it. Heart + {culture.derived.hope}.
                </dd>
                <dt>Parry {deriveParry(culture, attrs.wits)}</dt>
                <dd>How hard you are to hit: the number an enemy's attack must reach. Wits + {culture.derived.parry}.</dd>
              </dl>
            </div>
          )}
          {done.attributes && (
            <button className="make-next" onClick={() => next('attributes')}>
              Then their skills →
            </button>
          )}
        </Folio>

        {/* ── Skills ────────────────────────────────────────────────── */}
        <Folio
          n={num('skills')}
          label="What you're good at"
          open={openFolio === 'skills'}
          onToggle={fold('skills')}
          done={done.skills}
          summary={[cultureFavoured, ...extraFavoured].filter(Boolean).length ? `Favoured: ${[cultureFavoured, ...extraFavoured].filter(Boolean).join(', ')}` : ''}
          disabled={!culture}
        >
          <p className="make-teach">
            Each <b>skill</b> has a rank from 0 to 6. When you use a skill you roll one twelve-sided{' '}
            <b>Feat die</b> plus one six-sided <b>Success die per rank</b>, so rank 3 means three Success
            dice. Your people's upbringing has already set these; there's nothing to fill in.
          </p>
          {culture && (
            <ul className="make-skill-grid" aria-label="Starting skills">
              {Object.entries(culture.skills).map(([skill, rank]) => (
                <li key={skill} className={rank > 0 ? '' : 'is-zero'}>
                  <span>{skill}</span>
                  <b>{rank}</b>
                </li>
              ))}
            </ul>
          )}
          {culture && culture.favouredSkillChoices.length > 0 && (
            <>
              <p className="make-teach">
                One choice: make one of these two skills <b>Favoured</b>. A Favoured roll throws{' '}
                <b>two Feat dice and keeps the better</b>. It's what you're known for.
              </p>
              <div className="make-tags">
                {culture.favouredSkillChoices.map((s) => (
                  <button
                    key={s}
                    className={cultureFavoured === s ? 'chip is-active' : 'chip'}
                    aria-pressed={cultureFavoured === s}
                    onClick={() => {
                      setCultureFavoured(s);
                      setExtraFavoured((x) => x.filter((v) => v !== s));
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </>
          )}
          {culture && variant && extraFavouredCount > 0 && (
            <>
              <p className="make-teach">
                As {withArticle(variant.name)}, make {extraFavouredCount === 1 ? 'one more skill' : `${extraFavouredCount} more skills`}{' '}
                Favoured, <b>any you like</b>.
              </p>
              <div className="make-tags">
                {Object.keys(culture.skills)
                  .filter((s) => s !== cultureFavoured)
                  .map((s) => (
                    <button
                      key={s}
                      className={extraFavoured.includes(s) ? 'chip is-active' : 'chip'}
                      aria-pressed={extraFavoured.includes(s)}
                      onClick={() => setExtraFavoured((x) => toggle(x, s, extraFavouredCount))}
                    >
                      {s}
                    </button>
                  ))}
              </div>
            </>
          )}
          {done.skills && (
            <button className="make-next" onClick={() => next('skills')}>
              Then how they fight →
            </button>
          )}
        </Folio>

        {/* ── Combat proficiencies ──────────────────────────────────── */}
        {order.includes('combat') && (
          <Folio
            n={num('combat')}
            label="How you fight"
            open={openFolio === 'combat'}
            onToggle={fold('combat')}
            done={done.combat}
            summary={profGroups
              .map((g, i) => (profPicks[i] ? `${profPicks[i]} ${g.rank}` : ''))
              .filter(Boolean)
              .join(' · ')}
            disabled={!culture}
          >
            <p className="make-teach">
              <b>Combat Proficiencies</b> work like skills, but for families of weapons. When you attack,
              you roll one Success die per rank in that weapon's family. Your people's fighting tradition
              gives you these:
            </p>
            {profGroups.map((g, i) => {
              const takenElsewhere = profPicks.filter((p, j) => j !== i && p) as string[];
              const options = g.choices.filter((c) => !takenElsewhere.includes(c));
              const pick = profPicks[i] ?? null;
              const setPick = (v: string | null) => {
                setProfPicks((xs) => {
                  const copy = [...xs];
                  copy[i] = v;
                  return copy;
                });
                // Experience spent on weapon skills was priced from the old picks.
                setPeProfs(null);
                setPeFinished(false);
                setGear((g2) => ({ ...g2, weaponIds: {} }));
              };
              return (
                <div key={i}>
                  <span className="label-caps">
                    {g.choices.length === 2
                      ? `${g.choices[0]} or ${g.choices[1]}, at rank ${g.rank}`
                      : `Any one other, at rank ${g.rank}`}
                  </span>
                  {g.choices.length > 0 ? (
                    <div className="make-tags">
                      {options.map((c) => (
                        <button
                          key={c}
                          className={pick === c ? 'chip is-active' : 'chip'}
                          aria-pressed={pick === c}
                          onClick={() => setPick(c)}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <input
                      value={pick ?? ''}
                      placeholder="Weapon family"
                      aria-label={`Combat proficiency at rank ${g.rank}`}
                      onChange={(e) => setPick(e.target.value || null)}
                    />
                  )}
                </div>
              );
            })}
            {done.combat && (
              <button className="make-next" onClick={() => next('combat')}>
                Then what marks them →
              </button>
            )}
          </Folio>
        )}

        {/* ── Distinctive features ──────────────────────────────────── */}
        <Folio
          n={num('features')}
          label="What people notice"
          open={openFolio === 'features'}
          onToggle={fold('features')}
          done={done.features}
          summary={features.join(' · ')}
          disabled={!culture}
        >
          <p className="make-teach">
            Pick {featureCount === 2 ? 'two words' : `${featureCount} words`} for your hero's character.
            They guide how you play them, and they help: when one fits what you're attempting (a{' '}
            <i>Keen-eyed</i> hero searching a hillside), you're <b>Inspired</b>, so spending a point of
            Hope on that roll gives you two bonus dice instead of one.
          </p>
          {culture && (
            <div className="make-choices">
              {culture.distinctiveFeatures.map((f) => (
                <button
                  key={f}
                  className={features.includes(f) ? 'choice is-chosen' : 'choice'}
                  aria-pressed={features.includes(f)}
                  onClick={() => setFeatures((x) => toggle(x, f, featureCount))}
                >
                  <span className="choice-name">{f}</span>
                  {featureText.get(f.toLowerCase()) && (
                    <span className="choice-blurb">{featureText.get(f.toLowerCase())}</span>
                  )}
                </button>
              ))}
            </div>
          )}
          {done.features && (
            <button className="make-next" onClick={() => next('features')}>
              Then their name →
            </button>
          )}
        </Folio>

        {/* ── Name and age ──────────────────────────────────────────── */}
        <Folio
          n={num('name')}
          label="Name and age"
          open={openFolio === 'name'}
          onToggle={fold('name')}
          done={done.name}
          summary={[name.trim(), age && `age ${age}`].filter(Boolean).join(', ')}
        >
          <p className="make-teach">
            Any name will do, but one from your people's tradition helps the world feel real. Tap one to
            use it, or type your own.
          </p>
          <label className="make-field">
            <span className="label-caps">Called</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your hero's name"
              aria-label="Name"
            />
          </label>
          {culture?.names.map((list) => {
            const family = /family|surname/i.test(list.label);
            return (
              <details key={list.label} className="make-more">
                <summary>{list.label}</summary>
                <div className="make-tags">
                  {list.names.map((n) => (
                    <button
                      key={n}
                      className={(family ? familyName : givenName) === n ? 'chip is-active' : 'chip'}
                      onClick={() => pickName(n, family)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </details>
            );
          })}
          {culture?.languages && <p className="make-hint">{culture.languages}</p>}
          <label className="make-field">
            <span className="label-caps">Age (optional)</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              aria-label="Age"
              placeholder={ageHint(culture) ?? ''}
            />
          </label>
          {culture?.adventuringAge.note && <p className="make-hint">{culture.adventuringAge.note}</p>}
          <div className="make-field make-portrait">
            <span className="label-caps">Portrait (optional)</span>
            {portrait && <img className="make-portrait-thumb" src={portrait} alt={`${name.trim() || 'Your hero'}: portrait`} />}
            <span className="make-portrait-tools">
              <button className="ghost" onClick={() => portraitInput.current?.click()}>
                {portrait ? 'Choose another picture…' : 'Choose a picture…'}
              </button>
              {portrait && (
                <button className="ghost" onClick={() => setPortrait('')}>
                  No portrait
                </button>
              )}
            </span>
            <input
              ref={portraitInput}
              type="file"
              accept="image/*"
              hidden
              aria-label="Portrait picture"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setPortraitError('');
                readPortrait(file).then(setPortrait, (err: unknown) =>
                  setPortraitError(err instanceof PortraitError ? err.message : 'That picture could not be used.'),
                );
              }}
            />
          </div>
          {portraitError && <p className="make-hint" role="alert">{portraitError}</p>}
          <p className="make-hint">
            Your own picture of this hero, if you have one. It stays in this browser and goes with the character file
            and backups; you can change it on the sheet later.
          </p>
          {done.name && order.includes('calling') && (
            <button className="make-next" onClick={() => next('name')}>
              Then why they left home →
            </button>
          )}
        </Folio>

        {/* ── Calling(s) ────────────────────────────────────────────── */}
        {order.includes('calling') && (
          <Folio
            n={num('calling')}
            label="Why you left home"
            open={openFolio === 'calling'}
            onToggle={fold('calling')}
            done={done.calling}
            summary={chosenCallings.map((c) => c.name).join(' & ')}
          >
            <p className="make-teach">
              Your <b>Calling</b> is the reason you took to the road. It isn't a job, it's what drives you.
              It gives you two more Favoured skills, one extra distinctive feature, and a{' '}
              <b>Shadow Path</b>: the way despair would twist you if the darkness won.
              {callingsNeeded > 1 && (
                <>
                  {' '}
                  As {withArticle(variant?.name ?? '')}, choose <b>{callingsNeeded} Callings</b>; you get all of each.
                </>
              )}
            </p>
            <div className="make-choices">
              {callings.map((c) => (
                <button
                  key={c.id}
                  className={callingIds.includes(c.id) ? 'choice is-chosen' : 'choice'}
                  aria-pressed={callingIds.includes(c.id)}
                  onClick={() => toggleCalling(c.id)}
                >
                  <span className="choice-name">{c.name}</span>
                  {c.favouredSkillChoices.length > 0 && (
                    <span className="choice-note">{c.favouredSkillChoices.join(' · ')}</span>
                  )}
                </button>
              ))}
            </div>
            {chosenCallings.map((calling) => {
              const picks = callingFavoured[calling.id] ?? [];
              const already = new Set([...allFavoured].filter((s) => !picks.includes(s)));
              return (
                <div key={calling.id} className="make-detail">
                  {chosenCallings.length > 1 && <p className="make-rule-name">{calling.name}</p>}
                  {calling.description && paragraphs(calling.description)}
                  {calling.favouredSkillChoices.length > 0 && (
                    <div>
                      <span className="label-caps">
                        Make {calling.favouredSkillCount === 2 ? 'two' : calling.favouredSkillCount} of these Favoured
                      </span>
                      <div className="make-tags">
                        {calling.favouredSkillChoices.map((s) => (
                          <button
                            key={s}
                            className={picks.includes(s) ? 'chip is-active' : 'chip'}
                            aria-pressed={picks.includes(s)}
                            onClick={() =>
                              setCallingFavoured((m) => ({
                                ...m,
                                [calling.id]: toggle(picks, s, calling.favouredSkillCount),
                              }))
                            }
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                      {calling.favouredSkillChoices.some((s) => already.has(s)) && (
                        <p className="make-hint">
                          {calling.favouredSkillChoices.filter((s) => already.has(s)).join(' and ')} is
                          already Favoured. Picking it again adds nothing, so choose others.
                        </p>
                      )}
                    </div>
                  )}
                  <Rule kicker="You also gain this distinctive feature" rule={calling.additionalFeature} />
                  {calling.additionalFeature.choices.length > 0 && (
                    <div>
                      <span className="label-caps">Which kind?</span>
                      <div className="make-tags">
                        {calling.additionalFeature.choices.map((o) => (
                          <button
                            key={o}
                            className={featureChoices[calling.id] === o ? 'chip is-active' : 'chip'}
                            aria-pressed={featureChoices[calling.id] === o}
                            onClick={() => setFeatureChoices((m) => ({ ...m, [calling.id]: o }))}
                          >
                            {o}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <Rule kicker="Your Shadow Path: what to fear becoming" rule={calling.shadowPath} />
                </div>
              );
            })}
            {done.calling && order.includes('experience') && (
              <button className="make-next" onClick={() => next('calling')}>
                Then what they learned before →
              </button>
            )}
          </Folio>
        )}

        {/* ── Previous Experience ───────────────────────────────────── */}
        {pe && culture && (
          <Folio
            n={num('experience')}
            label="What you learned before"
            open={openFolio === 'experience'}
            onToggle={fold('experience')}
            done={done.experience}
            summary={`${pePoints - peLeft} of ${pePoints} points spent`}
            disabled={!done.combat}
          >
            <PreviousExperienceStep
              rules={pe}
              points={pePoints}
              baseSkills={baseSkills}
              skills={finalSkills}
              onSkills={(s) => {
                setPeSkills(s);
                setPeFinished(false);
              }}
              baseProficiencies={baseProfs}
              proficiencies={finalProfs}
              onProficiencies={(p) => {
                setPeProfs(p);
                setPeFinished(false);
              }}
            />
            {peLeft > 0 ? (
              <button className="make-next" onClick={() => { setPeFinished(true); next('experience'); }}>
                Leave {peLeft} unspent and go on →
              </button>
            ) : (
              <button className="make-next" onClick={() => next('experience')}>
                Then what they carry →
              </button>
            )}
          </Folio>
        )}

        {/* ── Starting gear ─────────────────────────────────────────── */}
        {hasGearStep && culture && (
          <Folio
            n={num('gear')}
            label="What you carry"
            open={openFolio === 'gear'}
            onToggle={fold('gear')}
            done={done.gear}
            summary={(() => {
              const g = resolveGear(gear, culture, creationRules, weaponLibrary, armourLibrary);
              return [...g.weapons, ...g.armour].map((x) => x.name).join(' · ');
            })()}
            disabled={!done.combat}
          >
            <StartingGearStep
              culture={culture}
              rules={creationRules}
              weaponLibrary={weaponLibrary}
              armourLibrary={armourLibrary}
              proficiencies={finalProfs}
              skillNames={Object.keys(culture.skills)}
              endurance={attrs ? deriveEndurance(culture, attrs.strength) : 0}
              parry={attrs ? deriveParry(culture, attrs.wits) : 0}
              value={gear}
              onChange={(g) => {
                setGear(g);
                setGearFinished(false);
              }}
            />
            <button
              className="make-next"
              onClick={() => {
                setGearFinished(true);
                next('gear');
              }}
            >
              Done packing →
            </button>
          </Folio>
        )}

        {/* ── Virtues and Rewards ────────────────────────────────── */}
        {hasVirtueStep && culture && creationRules && carried && (
          <Folio
            n={num('virtues')}
            label="Virtues and Rewards"
            open={openFolio === 'virtues'}
            onToggle={fold('virtues')}
            done={done.virtues}
            summary={[...virtuesRewards.virtues.map((v) => v.name), ...virtuesRewards.rewards.map((r) => r.name).filter(Boolean)].join(' · ')}
            disabled={!done.combat}
          >
            <VirtuesRewardsStep
              rules={creationRules}
              culture={culture}
              variant={variant}
              wisdom={wisdom}
              skillNames={Object.keys(culture.skills)}
              favoured={[...allFavoured]}
              weapons={carried.weapons}
              armour={carried.armour}
              value={virtuesRewards}
              onChange={setVirtuesRewards}
            />
          </Folio>
        )}

        {culture && attrs && (
          <div className="tablet make-tablet">
            <p className="make-tablet-name">{name.trim() || 'Your hero'}</p>
            <p className="make-tablet-sub">
              {[culture.name, variant?.name, chosenCallings.map((c) => c.name).join(' & ')].filter(Boolean).join(' · ')}
            </p>
            <div className="make-tablet-stats">
              <span>
                Endurance <b>{deriveEndurance(culture, attrs.strength)}</b>
              </span>
              <span>
                Hope <b>{deriveHope(culture, attrs.heart)}</b>
              </span>
              <span>
                Parry <b>{deriveParry(culture, attrs.wits)}</b>
              </span>
              {variant && (
                <span>
                  Valour <b>{variant.valour}</b> · Wisdom <b>{variant.wisdom}</b>
                </span>
              )}
            </div>
            <button className="make-sheet-open" onClick={() => setSheetOpen(true)}>
              See your sheet
            </button>
          </div>
        )}

        <p className="make-remaining" role="status">
          {remainingMessage(firstUndone)}
        </p>

        {!firstUndone && (
          <details className="make-more make-after">
            <summary>What the book has you do after this</summary>
            <ul>
              {!pe && (
                <li>
                  <b>Previous Experience:</b> points to raise skills or proficiencies, covering what your
                  hero learned before adventuring. Do this on your sheet.
                </li>
              )}
              {!hasGearStep && (
                <li>
                  <b>Starting gear:</b> weapons, armour and useful items, as your Standard of Living allows.
                </li>
              )}
              <li>
                <b>Valour and Wisdom</b> start at {variant ? variant.valour : 1}. Lagalag set this for you.
              </li>
              {!hasVirtueStep && (
                <li>
                  <b>
                    {variant
                      ? `${variant.startingVirtues} Virtues and ${variant.startingRewards} Rewards`
                      : 'One starting Virtue and one starting Reward'}
                  </b>{' '}
                  from the lists in your book. Add them on your sheet.
                </li>
              )}
              {variant?.rules.some((r) => /heirloom/i.test(r.name)) && (
                <li>
                  <b>Heirlooms:</b> your {variant.name}'s treasured possessions. The rule is on your sheet.
                </li>
              )}
            </ul>
          </details>
        )}

        <div className="make-actions">
          <button onClick={onCancel}>Back</button>
          <button className="primary" onClick={submit} disabled={!!firstUndone}>
            Take to the road
          </button>
        </div>
      </section>

      {/* The sheet as the choices stand: beside the steps on a wide
          screen (it stays in view as they scroll), a page of its own on a
          phone. Read-only, but it teaches as the real one does. */}
      <aside className={sheetOpen ? 'make-sheet is-open' : 'make-sheet'} aria-label="Your sheet so far">
        <div className="make-sheet-head">
          <span className="label-caps">Your sheet so far</span>
          <button className="ghost make-sheet-close" onClick={() => setSheetOpen(false)}>
            Back to the steps
          </button>
        </div>
        {draft ? (
          <HeroSheet
            hero={draft}
            preview
            companySize={companySize}
            weaponLibrary={weaponLibrary}
            armourLibrary={armourLibrary}
            onChange={() => {}}
            onResourceDelta={() => {}}
          />
        ) : (
          <p className="make-sheet-empty">
            Your sheet starts filling in once you have chosen your people and a row of Strength, Heart and Wits.
            Every step after that shows up here as you choose.
          </p>
        )}
      </aside>
    </div>
  );
}

function remainingMessage(stage: Stage | null): string {
  switch (stage) {
    case 'culture':
      return 'Start by choosing the people your hero comes from.';
    case 'attributes':
      return 'Next, take a row of Strength, Heart and Wits.';
    case 'skills':
      return 'Next, choose your Favoured skill.';
    case 'combat':
      return 'Next, choose how you fight.';
    case 'features':
      return 'Next, pick what people notice about you.';
    case 'name':
      return 'Next, give your hero a name.';
    case 'calling':
      return 'Next, choose why you left home.';
    case 'experience':
      return 'Next, spend your Previous Experience points.';
    case 'gear':
      return 'Next, pack what you carry (or skip it).';
    case 'virtues':
      return 'Last, choose your Virtue and Reward.';
    default:
      return 'Ready. They can take to the road.';
  }
}

/** "an Elf-lord", "a Lamp-warden". */
function withArticle(name: string): string {
  return `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
}

function ageHint(culture: Culture | null): string | null {
  const a = culture?.adventuringAge;
  if (!a || (a.min === undefined && a.max === undefined)) return null;
  if (a.min !== undefined && a.max !== undefined) return `usually ${a.min}–${a.max}`;
  if (a.min !== undefined) return `usually ${a.min} or older`;
  return `usually under ${a.max}`;
}

function paragraphs(text: string) {
  return text
    .split(/\n\s*\n/)
    .filter((p) => p.trim())
    .map((p, i) => <p key={i}>{p}</p>);
}

/** A named rule from the book, with a plain-words lead-in saying why it's
 * being shown. Rule text keeps the book's paragraph breaks and bullets. */
function Rule({ kicker, rule }: { kicker: string; rule: RuleText }) {
  return (
    <div className="make-rule">
      <span className="label-caps">{kicker}</span>
      <p className="make-rule-name">{rule.name}</p>
      {rule.text && <div className="make-rule-text">{paragraphs(rule.text)}</div>}
    </div>
  );
}

function PackPicker({ onImportPacks }: { onImportPacks: (files: File[]) => void }) {
  return (
    <label className="pack-picker">
      <span className="primary-like">Load a culture pack…</span>
      <input
        type="file"
        accept="application/json,.json"
        multiple
        aria-label="Load a culture pack"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          if (files.length) onImportPacks(files);
          e.target.value = '';
        }}
      />
    </label>
  );
}

/**
 * One question, numbered in the margin like a printed passage and
 * carrying its own answer once closed.
 */
function Folio({
  n,
  label,
  open,
  onToggle,
  done,
  summary,
  disabled,
  children,
}: {
  n: string;
  label: string;
  open: boolean;
  onToggle: () => void;
  done: boolean;
  summary?: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const cls = ['folio', 'make-folio', done ? 'is-done' : '', disabled ? 'is-disabled' : ''].filter(Boolean).join(' ');
  return (
    <details className={cls} open={open && !disabled}>
      <summary
        onClick={(e) => {
          e.preventDefault();
          if (!disabled) onToggle();
        }}
        aria-disabled={disabled || undefined}
      >
        <span className="make-folio-head">
          <span className="make-n">{n}</span>
          <span className="make-folio-label">{label}</span>
        </span>
        {done && summary && <span className="make-folio-answer">{summary}</span>}
      </summary>
      <div className="folio-body">{children}</div>
    </details>
  );
}
