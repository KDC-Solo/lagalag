import { useState } from 'react';
import type { AttributeSet, Calling, Culture, RuleText } from '../engine/culture.ts';
import {
  deriveEndurance,
  deriveHope,
  deriveParry,
} from '../engine/culture.ts';
import { createHeroFromChoices, finalAttributes, type AttributeKey } from '../engine/hero.ts';
import { rollSuccessDie, targetNumber } from '../engine/dice.ts';
import type { Hero } from '../engine/types.ts';

interface Props {
  cultures: Culture[];
  callings: Calling[];
  /** How many heroes the company will have once this one joins — the
   * Target Number shown depends on it (solo play lowers it). */
  companySize: number;
  onCreate: (hero: Hero) => void;
  onCancel: () => void;
  /** Lets the empty state load a pack in place instead of sending the
   * player off to find an import button. */
  onImportPack?: (file: File) => void;
}

/**
 * F1.1 — making a hero, in the order the core rules print the steps:
 * culture (with its blessing), attributes, derived stats, skills and
 * combat proficiencies, distinctive features, name and age — then the
 * calling. Each step is a folio that explains the idea it asks about in
 * plain words (N9: usable by someone who owns the books but hasn't read
 * them) and keeps its answer in the summary once done, so the hero
 * assembles in front of the player.
 *
 * Everything comes from the culture and calling data the player imported
 * from their own rulebook (C1 — the app ships none).
 */

type Stage = 'culture' | 'attributes' | 'skills' | 'combat' | 'features' | 'name' | 'calling';

const ATTRIBUTES: { key: AttributeKey; label: string; what: string }[] = [
  { key: 'strength', label: 'Strength', what: 'body: toughness, speed, force' },
  { key: 'heart', label: 'Heart', what: 'spirit: courage, warmth, drive' },
  { key: 'wits', label: 'Wits', what: 'mind: cleverness, alertness, sense' },
];

export function CharacterCreation({ cultures, callings, companySize, onCreate, onCancel, onImportPack }: Props) {
  const [cultureId, setCultureId] = useState('');
  const [setIndex, setSetIndex] = useState<number | null>(null);
  const [bonusAttribute, setBonusAttribute] = useState<AttributeKey | null>(null);
  const [cultureFavoured, setCultureFavoured] = useState<string | null>(null);
  const [profPicks, setProfPicks] = useState<(string | null)[]>([]);
  const [features, setFeatures] = useState<string[]>([]);
  const [givenName, setGivenName] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [callingId, setCallingId] = useState('');
  const [callingFavoured, setCallingFavoured] = useState<string[]>([]);
  const [featureChoice, setFeatureChoice] = useState('');
  const [openFolio, setOpenFolio] = useState<Stage | null>('culture');

  const culture = cultures.find((c) => c.id === cultureId) ?? null;
  const calling = callings.find((c) => c.id === callingId) ?? null;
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
        {onImportPack && <PackPicker onImportPack={onImportPack} />}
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
  const callingCount = calling?.favouredSkillCount ?? 2;
  const attrs = culture && attributeSet ? finalAttributes(culture, attributeSet, bonusAttribute) : null;

  const done: Record<Stage, boolean> = {
    culture: !!culture,
    attributes: !!attributeSet && (bonusPoints === 0 || bonusAttribute !== null),
    skills: !!culture && (culture.favouredSkillChoices.length === 0 || cultureFavoured !== null),
    combat: !!culture && profGroups.every((_, i) => !!profPicks[i]),
    features:
      !!culture &&
      (culture.distinctiveFeatures.length === 0 ||
        features.length >= Math.min(featureCount, culture.distinctiveFeatures.length)),
    name: !!name.trim(),
    calling:
      callings.length === 0 ||
      (!!calling &&
        callingFavoured.length >= Math.min(callingCount, calling.favouredSkillChoices.length) &&
        (calling.additionalFeature.choices.length === 0 || !!featureChoice)),
  };
  const order: Stage[] = ['culture', 'attributes', 'skills', 'combat', 'features', 'name', 'calling'];
  const firstUndone = order.find((s) => !done[s]) ?? null;

  function next(stage: Stage) {
    const i = order.indexOf(stage);
    const after = order.slice(i + 1).find((s) => !done[s]) ?? order[i + 1] ?? null;
    setOpenFolio(after);
  }

  function chooseCulture(id: string) {
    if (id === cultureId) return;
    setCultureId(id);
    // Everything downstream came from the old culture's lists.
    setSetIndex(null);
    setBonusAttribute(null);
    setCultureFavoured(null);
    setProfPicks([]);
    setFeatures([]);
    setGivenName('');
    setFamilyName('');
  }

  function chooseCalling(id: string) {
    setCallingId(id);
    setCallingFavoured([]);
    setFeatureChoice('');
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

  function submit() {
    if (!culture || !attributeSet || !name.trim() || firstUndone) return;
    const combatProficiencies: Record<string, number> = {};
    profGroups.forEach((g, i) => {
      const pick = profPicks[i]?.trim();
      if (pick) combatProficiencies[pick] = Math.max(combatProficiencies[pick] ?? 0, g.rank);
    });
    const parsedAge = Number.parseInt(age, 10);
    onCreate(
      createHeroFromChoices({
        name: name.trim(),
        culture,
        calling,
        attributeSet,
        bonusAttribute,
        favouredSkills: [...(cultureFavoured ? [cultureFavoured] : []), ...callingFavoured],
        distinctiveFeatures: features,
        combatProficiencies,
        additionalFeatureChoice: featureChoice || undefined,
        age: Number.isFinite(parsedAge) ? parsedAge : undefined,
      }),
    );
  }

  const soloTn = companySize === 1;

  return (
    <section className="make">
      <header className="make-head">
        <h2 className="make-title">Make a hero</h2>
        <p className="make-sub">
          Seven steps, in the order your rulebook gives them. Each one explains itself; your hero
          fills in at the bottom as you go.
        </p>
      </header>

      {/* ── 1. Heroic Culture ─────────────────────────────────────── */}
      <Folio
        n="1"
        label="Your people"
        open={openFolio === 'culture'}
        onToggle={() => setOpenFolio(openFolio === 'culture' ? null : 'culture')}
        done={done.culture}
        summary={culture?.name}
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
            <button className="make-next" onClick={() => next('culture')}>
              Then their measure →
            </button>
          </div>
        )}
      </Folio>

      {/* ── 2. Attributes (and the derived stats they produce) ────── */}
      <Folio
        n="2"
        label="Strength, Heart, Wits"
        open={openFolio === 'attributes'}
        onToggle={() => setOpenFolio(openFolio === 'attributes' ? null : 'attributes')}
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
                Your blessing ({culture.blessing.name}) adds{' '}
                {bonusPoints} to one of these.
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

      {/* ── 3. Skills ─────────────────────────────────────────────── */}
      <Folio
        n="3"
        label="What you're good at"
        open={openFolio === 'skills'}
        onToggle={() => setOpenFolio(openFolio === 'skills' ? null : 'skills')}
        done={done.skills}
        summary={cultureFavoured ? `Favoured: ${cultureFavoured}` : ''}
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
                  onClick={() => setCultureFavoured(s)}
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

      {/* ── 4. Combat proficiencies ───────────────────────────────── */}
      {profGroups.length > 0 && (
        <Folio
          n="4"
          label="How you fight"
          open={openFolio === 'combat'}
          onToggle={() => setOpenFolio(openFolio === 'combat' ? null : 'combat')}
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
            const setPick = (v: string | null) =>
              setProfPicks((xs) => {
                const copy = [...xs];
                copy[i] = v;
                return copy;
              });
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

      {/* ── 5. Distinctive features ───────────────────────────────── */}
      <Folio
        n={profGroups.length > 0 ? '5' : '4'}
        label="What people notice"
        open={openFolio === 'features'}
        onToggle={() => setOpenFolio(openFolio === 'features' ? null : 'features')}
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
          <div className="make-tags">
            {culture.distinctiveFeatures.map((f) => (
              <button
                key={f}
                className={features.includes(f) ? 'chip is-active' : 'chip'}
                aria-pressed={features.includes(f)}
                onClick={() => setFeatures((x) => toggle(x, f, featureCount))}
              >
                {f}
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

      {/* ── 6. Name and age ───────────────────────────────────────── */}
      <Folio
        n={profGroups.length > 0 ? '6' : '5'}
        label="Name and age"
        open={openFolio === 'name'}
        onToggle={() => setOpenFolio(openFolio === 'name' ? null : 'name')}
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
        {culture?.adventuringAge?.note && <p className="make-hint">{culture.adventuringAge.note}</p>}
        {done.name && callings.length > 0 && (
          <button className="make-next" onClick={() => next('name')}>
            Then why they left home →
          </button>
        )}
      </Folio>

      {/* ── 7. Calling ────────────────────────────────────────────── */}
      {callings.length > 0 && (
        <Folio
          n={profGroups.length > 0 ? '7' : '6'}
          label="Why you left home"
          open={openFolio === 'calling'}
          onToggle={() => setOpenFolio(openFolio === 'calling' ? null : 'calling')}
          done={done.calling}
          summary={calling ? [calling.name, ...callingFavoured].join(' · ') : ''}
        >
          <p className="make-teach">
            Your <b>Calling</b> is the reason you took to the road. It isn't a job, it's what drives you.
            It gives you two more Favoured skills, one extra distinctive feature, and a{' '}
            <b>Shadow Path</b>: the way despair would twist you if the darkness won.
          </p>
          <div className="make-choices">
            {callings.map((c) => (
              <button
                key={c.id}
                className={c.id === callingId ? 'choice is-chosen' : 'choice'}
                aria-pressed={c.id === callingId}
                onClick={() => chooseCalling(c.id)}
              >
                <span className="choice-name">{c.name}</span>
                {c.favouredSkillChoices.length > 0 && (
                  <span className="choice-note">{c.favouredSkillChoices.join(' · ')}</span>
                )}
              </button>
            ))}
          </div>
          {calling && (
            <div className="make-detail">
              {calling.description && paragraphs(calling.description)}
              {calling.favouredSkillChoices.length > 0 && (
                <div>
                  <span className="label-caps">
                    Make {callingCount === 2 ? 'two' : callingCount} of these Favoured
                  </span>
                  <div className="make-tags">
                    {calling.favouredSkillChoices.map((s) => (
                      <button
                        key={s}
                        className={callingFavoured.includes(s) ? 'chip is-active' : 'chip'}
                        aria-pressed={callingFavoured.includes(s)}
                        onClick={() => setCallingFavoured((x) => toggle(x, s, callingCount))}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  {cultureFavoured && calling.favouredSkillChoices.includes(cultureFavoured) && (
                    <p className="make-hint">
                      {cultureFavoured} is already Favoured from your culture. Picking it again adds
                      nothing, so choose the other two.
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
                        className={featureChoice === o ? 'chip is-active' : 'chip'}
                        aria-pressed={featureChoice === o}
                        onClick={() => setFeatureChoice(o)}
                      >
                        {o}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <Rule kicker="Your Shadow Path: what to fear becoming" rule={calling.shadowPath} />
            </div>
          )}
        </Folio>
      )}

      {culture && attrs && (
        <div className="tablet make-tablet">
          <p className="make-tablet-name">{name.trim() || 'Your hero'}</p>
          <p className="make-tablet-sub">{[culture.name, calling?.name].filter(Boolean).join(' · ')}</p>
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
          </div>
        </div>
      )}

      <p className="make-remaining" role="status">
        {remainingMessage(firstUndone)}
      </p>

      {!firstUndone && (
        <details className="make-more make-after">
          <summary>What the book has you do after this</summary>
          <ul>
            <li>
              <b>Previous Experience:</b> 10 points to raise skills or proficiencies, covering what your
              hero learned before adventuring. Do this on your sheet.
            </li>
            <li>
              <b>Starting gear:</b> weapons, armour and travelling gear, as your Standard of Living
              allows.
            </li>
            <li>
              <b>Valour and Wisdom</b> start at 1. Lagalag sets this for you.
            </li>
            <li>
              <b>One starting Virtue and one starting Reward</b> from the lists in your book. Add them
              on your sheet.
            </li>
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
      return 'Last, choose why you left home.';
    default:
      return 'Ready. They can take to the road.';
  }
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

function PackPicker({ onImportPack }: { onImportPack: (file: File) => void }) {
  return (
    <label className="pack-picker">
      <span className="primary-like">Load a culture pack…</span>
      <input
        type="file"
        accept="application/json,.json"
        aria-label="Load a culture pack"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onImportPack(file);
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
