import { useMemo, useState } from 'react';
import { BookPicture } from './BookPicture.tsx';
import type { WorldMap } from '../engine/worldMap.ts';
import type { Hero } from '../engine/types.ts';
import { shieldParry, totalLoad, totalProtection, type Armour, type Weapon } from '../engine/gear.ts';
import { deriveHeroStates } from '../engine/hero.ts';
import { targetNumber } from '../engine/dice.ts';
import { SKILL_COLUMNS } from '../data/skills.ts';

const ATTRIBUTE_LABEL = { strength: 'Strength', heart: 'Heart', wits: 'Wits' } as const;
import type { ResourceField } from '../engine/resources.ts';

interface Props {
  hero: Hero;
  /** Live resource changes are logged, so they go through the app's
   * action layer rather than being written straight onto the hero. */
  onResourceDelta: (field: ResourceField, delta: number) => void;
  /** Imported reference libraries; empty until the player brings their
   * own, in which case the gear section simply doesn't appear. */
  weaponLibrary: Weapon[];
  armourLibrary: Armour[];
  /** A picture of the hero's folk, from the player's own book. */
  picture?: WorldMap;
  /** Saves this character alone to a file, to bring into another campaign. */
  onExport?: () => void;
  onChange: (hero: Hero) => void;
  /** For the Target Numbers printed under each Attribute (solo play
   * lowers them). */
  companySize: number;
  /** Tapping a skill's name rolls it. Omitted where there's no roll panel. */
  onRollSkill?: (skill: string) => void;
  /** Omitted when the sheet *is* the page rather than something opened
   * over it — there is then nothing to close back to. */
  onClose?: () => void;
}

/**
 * F1.1's other half — where a real character is copied in.
 *
 * Built read-first. The sheet is consulted constantly and edited maybe
 * twice a campaign, so it renders as the artifact a player recognises and
 * only becomes a form when they ask for one. The previous version made
 * every value a live stepper: forty-odd controls to read twenty numbers.
 *
 * Ranks are the exception and stay tappable in both modes — they're the
 * thing most often changed, and a pip is one tap where a stepper was
 * three presses.
 */

const MAX_RANK = 6;

export function HeroSheet({
  hero,
  onResourceDelta,
  weaponLibrary,
  picture,
  onExport,
  armourLibrary,
  onChange,
  companySize,
  onRollSkill,
  onClose,
}: Props) {
  const [editing, setEditing] = useState(false);
  const [newSkill, setNewSkill] = useState('');
  const [newProficiency, setNewProficiency] = useState('');

  const favoured = useMemo(() => new Set(hero.favouredSkills ?? []), [hero.favouredSkills]);
  const states = deriveHeroStates(hero);

  function setField<K extends keyof Hero>(key: K, value: Hero[K]) {
    onChange({ ...hero, [key]: value });
  }

  function setSkill(name: string, rank: number) {
    onChange({ ...hero, skills: { ...hero.skills, [name]: clamp(rank) } });
  }

  function setProficiency(name: string, rank: number) {
    onChange({ ...hero, combatProficiencies: { ...hero.combatProficiencies, [name]: clamp(rank) } });
  }

  function toggleFavoured(name: string) {
    const next = new Set(favoured);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setField('favouredSkills', [...next]);
  }

  function without(record: Record<string, number>, name: string) {
    const next = { ...record };
    delete next[name];
    return next;
  }

  function addSkill() {
    const name = newSkill.trim();
    if (!name || name in hero.skills) return;
    setSkill(name, 0);
    setNewSkill('');
  }

  function addProficiency() {
    const name = newProficiency.trim();
    if (!name || name in hero.combatProficiencies) return;
    setProficiency(name, 1);
    setNewProficiency('');
  }

  // The book prints skills in three columns, one per Attribute (core
  // p.60-61); anything a house rule added sits after them.
  const columned = new Set(SKILL_COLUMNS.flatMap((c) => c.skills));
  const otherSkills = Object.keys(hero.skills).filter((n) => !columned.has(n));
  const proficiencyNames = Object.keys(hero.combatProficiencies);
  const descriptor = [hero.culture, hero.calling].filter(Boolean).join(' · ');
  const weapons = hero.weapons ?? [];
  const armour = hero.armour ?? [];
  const showGear =
    weaponLibrary.length > 0 || armourLibrary.length > 0 || weapons.length > 0 || armour.length > 0;

  const attributeTn = (attr: 'strength' | 'heart' | 'wits') =>
    targetNumber(hero.attributes[attr], companySize) + (hero.targetNumberModifiers?.[attr] ?? 0);

  return (
    <section className="sheet sheet-book">
      <header className="sheet-top">
        {picture && <BookPicture picture={picture} name={hero.name} className="sheet-picture" />}
        <div className="sheet-ident">
          {editing ? (
            <input
              className="sheet-name-input"
              value={hero.name}
              aria-label="Name"
              onChange={(e) => setField('name', e.target.value)}
            />
          ) : (
            <h3 className="sheet-name">{hero.name}</h3>
          )}
          {editing ? (
            <div className="sheet-add">
              <input
                value={hero.culture}
                aria-label="Culture"
                placeholder="Culture"
                onChange={(e) => setField('culture', e.target.value)}
              />
              <input
                value={hero.calling}
                aria-label="Calling"
                placeholder="Calling"
                onChange={(e) => setField('calling', e.target.value)}
              />
            </div>
          ) : (
            descriptor && (
              <p className="sheet-sub">
                {descriptor}
                {hero.age !== undefined && <> · age {hero.age}</>}
                {hero.standardOfLiving && <> · {hero.standardOfLiving}</>}
              </p>
            )
          )}
        </div>
        <div className="sheet-actions">
          {states.weary && <span className="badge">Weary</span>}
          {states.miserable && <span className="badge">Miserable</span>}
          {hero.wounded && <span className="badge">{hero.woundTreated ? 'Wounded · treated' : 'Wounded'}</span>}
          <button onClick={() => setEditing((e) => !e)}>{editing ? 'Done editing' : 'Edit'}</button>
          {onExport && !editing && (
            <button className="ghost" onClick={onExport} title="Save this character alone to a file, to bring into another campaign or browser">
              Export character
            </button>
          )}
          {onClose && (
            <button className="ghost" onClick={onClose}>
              Close
            </button>
          )}
        </div>
      </header>

      {/* What creation copied from the book, so the sheet can say what the
          blessing and Shadow Path *do* without the culture library. */}
      <div className="sheet-pages">
      <div className="sheet-page sheet-page-left">
      {(hero.culturalBlessing || hero.shadowPaths?.length || hero.variant || hero.virtueRules?.length) && (
        <div className="sheet-lore">
          {hero.culturalBlessing && <LoreNote kicker="Blessing" rule={hero.culturalBlessing} />}
          {(hero.shadowPaths ?? []).map((p) => (
            <LoreNote key={p.name} kicker="Shadow Path" rule={p} />
          ))}
          {(hero.virtueRules ?? []).map((r) => (
            <LoreNote key={`v-${r.name}`} kicker="Virtue" rule={r} />
          ))}
          {(hero.rewardRules ?? []).map((r, i) => (
            <LoreNote key={`r-${r.name}-${i}`} kicker="Reward" rule={r} />
          ))}
          {hero.variant?.rules.map((r) => (
            <LoreNote key={r.name} kicker={hero.variant!.name} rule={r} />
          ))}
        </div>
      )}

      <Rule />

      {/* The official sheet's three stones: each Attribute's Target Number
          in a big diamond, its rating in a small one at the diamond's
          point, and beneath, the rating that grows from it (Endurance from
          Strength, Hope from Heart, Parry from Wits; core p.29). */}
      <div className="sheet-attrs">
        {(['strength', 'heart', 'wits'] as const).map((attr) => {
          const name = ATTRIBUTE_LABEL[attr];
          const tn = attributeTn(attr);
          const shield = shieldParry(armour);
          const derived =
            attr === 'strength'
              ? { label: 'Endurance', value: hero.resources.enduranceMax, note: null }
              : attr === 'heart'
                ? { label: 'Hope', value: hero.resources.hopeMax, note: null }
                : hero.parry !== undefined
                  ? { label: 'Parry', value: hero.parry + shield, note: shield > 0 ? `with shield +${shield}` : null }
                  : null;
          return (
            <div className="stat-stone" key={attr}>
              <span className="stat-name">{name}</span>
              <div className="stat-gems">
                <div className="stat-rating" title={`${name} rating`}>
                  <b className="sheet-attr-value" aria-label={`${name} rating ${hero.attributes[attr]}`}>
                    {hero.attributes[attr]}
                  </b>
                </div>
                <div className="stat-tn" title={`${name} Target Number`}>
                  <span className="stat-tn-label">TN</span>
                  <b className="sheet-attr-tn" aria-label={`${name} Target Number ${tn}`}>
                    {tn}
                  </b>
                </div>
              </div>
              {editing && (
                <label className="stat-edit">
                  <span className="label-caps">Rating</span>
                  <input
                    type="number"
                    className="sheet-attr-input"
                    value={hero.attributes[attr]}
                    aria-label={name}
                    onChange={(e) => setField('attributes', { ...hero.attributes, [attr]: clamp(Number(e.target.value)) })}
                  />
                </label>
              )}
              {hero.targetNumberModifiers?.[attr] ? (
                <span className="sheet-attr-note">
                  {hero.targetNumberModifiers[attr]! > 0 ? '+' : '−'}
                  {Math.abs(hero.targetNumberModifiers[attr]!)} from a Virtue
                </span>
              ) : null}
              {derived && (
                <div className="stat-derived">
                  <span className="label-caps">{derived.label}</span> <b>{derived.value}</b>
                  {derived.note && <span className="stat-derived-note">{derived.note}</span>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="stat-teach">
        The diamond is each Attribute&rsquo;s <b>Target Number</b>: when you roll a skill, your dice must reach the TN of the
        Attribute it sits under. The small stone is the Attribute itself; beneath is what grows from it.
      </p>

      <Rule thin />

      <div className="sheet-pools">
        <Pool
          label="Endurance"
          value={hero.resources.endurance}
          max={hero.resources.enduranceMax}
          against={hero.resources.fatigue}
          againstLabel="Fatigue"
          tone="endurance"
          mark={states.load}
          caption={`Load ${states.load}${hero.resources.fatigue ? ` with Fatigue ${hero.resources.fatigue}` : ''}: you're Weary if Endurance falls to the red line.`}
          onDelta={(d) => onResourceDelta('endurance', d)}
          onAgainstDelta={(d) => onResourceDelta('fatigue', d)}
          editing={editing}
          onMax={(n) => onChange({ ...hero, resources: { ...hero.resources, enduranceMax: n } })}
        />
        <Pool
          label="Hope"
          value={hero.resources.hope}
          max={hero.resources.hopeMax}
          against={hero.resources.shadow}
          againstLabel="Shadow"
          tone="hope"
          hatch={hero.resources.shadow}
          caption="Shadow creeps in from the left; when it reaches your Hope you're Miserable."
          onDelta={(d) => onResourceDelta('hope', d)}
          onAgainstDelta={(d) => onResourceDelta('shadow', d)}
          editing={editing}
          onMax={(n) => onChange({ ...hero, resources: { ...hero.resources, hopeMax: n } })}
        />
      </div>

      <div className="sheet-derived">
        <RankLine label="Valour" rank={hero.valour} onSet={(r) => setField('valour', r)} />
        <RankLine label="Wisdom" rank={hero.wisdom} onSet={(r) => setField('wisdom', r)} />
        <span className="rank-inline">
          Shadow points
          <Stepper
            label="Shadow points"
            value={hero.resources.shadowPoints}
            onDelta={(d) => onResourceDelta('shadowPoints', d)}
          />
        </span>
        <span className="rank-inline">
          Shadow scars
          <Stepper
            label="Shadow scars"
            value={hero.resources.shadowScars}
            onDelta={(d) => onResourceDelta('shadowScars', d)}
          />
        </span>
      </div>

      </div>

      <div className="sheet-page sheet-page-right">
      <div className="sheet-section-head">
        <span className="sheet-section-title">Skills</span>
        {onRollSkill && <span className="sheet-tally">tap a skill to roll it</span>}
      </div>

      <div className="skill-columns">
        {SKILL_COLUMNS.map((col) => (
          <div className="skill-column" key={col.attribute}>
            <div className="skill-column-head">
              <span className="label-caps">{ATTRIBUTE_LABEL[col.attribute]}</span>
              <span className="skill-column-tn">TN {attributeTn(col.attribute)}</span>
            </div>
            {col.skills
              .filter((name) => name in hero.skills)
              .map((name) => (
                <RankRow
                  key={name}
                  name={name}
                  rank={hero.skills[name]}
                  favoured={favoured.has(name)}
                  editing={editing}
                  onRoll={onRollSkill ? () => onRollSkill(name) : undefined}
                  onSet={(r) => setSkill(name, r)}
                  onToggleFavoured={() => toggleFavoured(name)}
                  onRemove={() => setField('skills', without(hero.skills, name))}
                />
              ))}
          </div>
        ))}
      </div>
      {otherSkills.length > 0 && (
        <div className="sheet-grid">
          {otherSkills.map((name) => (
            <RankRow
              key={name}
              name={name}
              rank={hero.skills[name]}
              favoured={favoured.has(name)}
              editing={editing}
              onRoll={onRollSkill ? () => onRollSkill(name) : undefined}
              onSet={(r) => setSkill(name, r)}
              onToggleFavoured={() => toggleFavoured(name)}
              onRemove={() => setField('skills', without(hero.skills, name))}
            />
          ))}
        </div>
      )}

      <p className="sheet-legend">★ favoured — rolls two Feat dice and keeps the better</p>

      {editing && (
        <AddRow label="skill" value={newSkill} placeholder="Add a skill" onChange={setNewSkill} onAdd={addSkill} />
      )}

      <Rule />

      <div className="sheet-section-head">
        <span className="sheet-section-title">Weapon skills</span>
      </div>
      {proficiencyNames.length === 0 ? (
        <p className="sheet-empty">
          None yet — add the weapon skills from your sheet so attacks can roll against them.
        </p>
      ) : (
        <div className="sheet-grid">
          {proficiencyNames.map((name) => (
            <RankRow
              key={name}
              name={name}
              rank={hero.combatProficiencies[name]}
              editing={editing}
              onSet={(r) => setProficiency(name, r)}
              onRemove={() => setField('combatProficiencies', without(hero.combatProficiencies, name))}
            />
          ))}
        </div>
      )}
      {editing && (
        <AddRow
          label="combat proficiency"
          value={newProficiency}
          placeholder="Swords, Bows, Axes…"
          onChange={setNewProficiency}
          onAdd={addProficiency}
        />
      )}

      {showGear && (
        <>
          <Rule />
          <div className="sheet-section-head">
            <span className="sheet-section-title">War gear</span>
            {(weapons.length > 0 || armour.length > 0) && (
              <span className="sheet-tally">
                Load <b>{totalLoad(weapons, armour, hero.culturalBlessing?.effects?.halveArmourLoad)}</b> · Protection <b>{totalProtection(armour)}d</b>
              </span>
            )}
          </div>
          <div className="sheet-gear">
            {weapons.map((w, i) => (
              <GearLine
                key={`${w.id}-${i}`}
                text={`${w.name} — Damage ${w.damage} · Injury ${w.injury} · Load ${w.load}${w.notes ? ` · ${w.notes}` : ''}`}
                name={w.name}
                editing={editing}
                onRemove={() => setField('weapons', weapons.filter((_, j) => j !== i))}
              />
            ))}
            {armour.map((a, i) => (
              <GearLine
                key={`${a.id}-${i}`}
                text={`${a.name} — ${describeArmour(a)}`}
                name={a.name}
                editing={editing}
                onRemove={() => setField('armour', armour.filter((_, j) => j !== i))}
              />
            ))}
            {weapons.length === 0 && armour.length === 0 && <p className="sheet-empty">Nothing carried.</p>}
          </div>
          {editing && (
            <>
              <LibraryPicker
                label="weapons"
                library={weaponLibrary}
                describe={(w) => `${w.name} (${w.damage}/${w.injury})`}
                onPick={(w) => setField('weapons', [...weapons, w])}
              />
              <LibraryPicker
                label="armour"
                library={armourLibrary}
                describe={(a) => `${a.name} (${a.protection}d)`}
                onPick={(a) => setField('armour', [...armour, a])}
              />
            </>
          )}
        </>
      )}

      <Rule />

      <div className="sheet-lists">
        <ListField
          label="Distinctive features"
          values={hero.distinctiveFeatures ?? []}
          editing={editing}
          onChange={(v) => setField('distinctiveFeatures', v)}
        />
        <ListField label="Virtues" values={hero.virtues} editing={editing} onChange={(v) => setField('virtues', v)} />
        <ListField label="Rewards" values={hero.rewards} editing={editing} onChange={(v) => setField('rewards', v)} />
        <ListField label="Gear" values={hero.gear} editing={editing} onChange={(v) => setField('gear', v)} />
      </div>
      </div>
      </div>
    </section>
  );
}

/**
 * A live pool, read against what erodes it: Fatigue eats into Endurance
 * and Shadow into Hope, and crossing those lines is what makes a hero
 * Weary or Miserable (F1.15) — so the pair belongs in one reading.
 */
function Pool({
  label,
  value,
  max,
  against,
  againstLabel,
  tone,
  mark,
  hatch,
  caption,
  editing,
  onDelta,
  onAgainstDelta,
  onMax,
}: {
  label: string;
  value: number;
  /** The maximum the bar is drawn against; 0 = unknown, the bar is full. */
  max: number;
  against: number;
  againstLabel: string;
  tone: 'endurance' | 'hope';
  /** A threshold drawn as a red line (Load, for Endurance). */
  mark?: number;
  /** A quantity hatched in from the left (Shadow, for Hope). */
  hatch?: number;
  caption: string;
  editing: boolean;
  onDelta: (delta: number) => void;
  onAgainstDelta: (delta: number) => void;
  onMax: (max: number) => void;
}) {
  const scale = Math.max(max, value, 1);
  const pct = (n: number) => `${Math.min(100, Math.max(0, (n / scale) * 100))}%`;
  return (
    <div className={`pool tone-${tone}`}>
      <div className="pool-head">
        <span className="label-caps">{label}</span>
        <span className="pool-figure">
          <Stepper label={label} value={value} onDelta={onDelta} />
          {editing ? (
            <label className="pool-max">
              of
              <input
                type="number"
                min={0}
                value={max}
                aria-label={`Maximum ${label}`}
                onChange={(e) => onMax(clamp(Number(e.target.value)))}
              />
            </label>
          ) : (
            max > 0 && <span className="pool-of">of {max}</span>
          )}
        </span>
      </div>
      <div className="pool-track" role="presentation">
        <div className="pool-fill" style={{ width: pct(value) }} />
        {hatch ? <div className="pool-hatch" style={{ width: pct(hatch) }} /> : null}
        {mark ? <div className="pool-mark" style={{ left: pct(mark) }} title={`${label} threshold ${mark}`} /> : null}
      </div>
      <p className="pool-caption">{caption}</p>
      <div className="pool-foot">
        <span className="rank-inline subtle">
          {againstLabel}
          <Stepper label={againstLabel} value={against} onDelta={onAgainstDelta} />
        </span>
      </div>
    </div>
  );
}

function Stepper({
  label,
  value,
  onDelta,
}: {
  label: string;
  value: number;
  onDelta: (delta: number) => void;
}) {
  return (
    <span className="stepper">
      <button onClick={() => onDelta(-1)} aria-label={`Decrease ${label}`}>
        −
      </button>
      <b>{value}</b>
      <button onClick={() => onDelta(1)} aria-label={`Increase ${label}`}>
        +
      </button>
    </span>
  );
}

function clamp(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

/** The sheet's divider — ruled like the printed page, not a CSS border. */
function Rule({ thin = false }: { thin?: boolean }) {
  return <div className={thin ? 'sheet-rule thin' : 'sheet-rule'} role="presentation" />;
}

/**
 * Ranks as pips. Tapping pip N sets rank N; tapping the pip that *is* the
 * current rank steps back down, so a mis-tap costs one more tap instead of
 * a trip to another control.
 */
function Pips({ name, rank, onSet }: { name: string; rank: number; onSet: (rank: number) => void }) {
  return (
    <span className="pips">
      {Array.from({ length: MAX_RANK }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          className="pip"
          aria-pressed={n <= rank}
          aria-label={`Set ${name} to rank ${n}`}
          onClick={() => onSet(rank === n ? n - 1 : n)}
        />
      ))}
    </span>
  );
}

function RankRow({
  name,
  rank,
  favoured = false,
  editing,
  onRoll,
  onSet,
  onToggleFavoured,
  onRemove,
}: {
  name: string;
  rank: number;
  favoured?: boolean;
  editing: boolean;
  onRoll?: () => void;
  onSet: (rank: number) => void;
  onToggleFavoured?: () => void;
  onRemove: () => void;
}) {
  return (
    <div className={favoured ? 'rank-row is-favoured' : 'rank-row'}>
      {onRoll && !editing ? (
        <button type="button" className="rank-name rank-roll" onClick={onRoll} aria-label={`Roll ${name}`}>
          {name}
          {favoured && (
            <span className="rank-star" aria-label="favoured">
              ★
            </span>
          )}
        </button>
      ) : (
        <span className="rank-name">
          {name}
          {favoured && (
            <span className="rank-star" aria-label="favoured">
              ★
            </span>
          )}
        </span>
      )}
      <Pips name={name} rank={rank} onSet={onSet} />
      {editing && (
        <span className="rank-tools">
          {onToggleFavoured && (
            <button
              className="ghost icon"
              aria-label={favoured ? `Unmark ${name} as favoured` : `Mark ${name} as favoured`}
              onClick={onToggleFavoured}
            >
              ★
            </button>
          )}
          <button className="ghost icon" aria-label={`Remove ${name}`} onClick={onRemove}>
            ✕
          </button>
        </span>
      )}
    </div>
  );
}

/** Valour and Wisdom read with the derived stats but are player-set. */
function RankLine({ label, rank, onSet }: { label: string; rank: number; onSet: (rank: number) => void }) {
  return (
    <span className="rank-inline">
      {label} <Pips name={label} rank={rank} onSet={onSet} />
    </span>
  );
}

function AddRow({
  label,
  value,
  placeholder,
  onChange,
  onAdd,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onAdd: () => void;
}) {
  return (
    <div className="sheet-add">
      <input
        value={value}
        placeholder={placeholder}
        aria-label={`New ${label}`}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onAdd();
          }
        }}
      />
      <button onClick={onAdd} disabled={!value.trim()} aria-label={`Add ${label}`}>
        Add
      </button>
    </div>
  );
}

function GearLine({
  text,
  name,
  editing,
  onRemove,
}: {
  text: string;
  name: string;
  editing: boolean;
  onRemove: () => void;
}) {
  return (
    <div className="gear-line">
      <span>{text}</span>
      {editing && (
        <button className="ghost icon" aria-label={`Remove ${name}`} onClick={onRemove}>
          ✕
        </button>
      )}
    </div>
  );
}

function LibraryPicker<T extends { id: string; name: string }>({
  label,
  library,
  describe,
  onPick,
}: {
  label: string;
  library: T[];
  describe: (item: T) => string;
  onPick: (item: T) => void;
}) {
  const [pick, setPick] = useState('');
  if (library.length === 0) return null;
  return (
    <div className="sheet-add">
      <select value={pick} aria-label={`Choose ${label}`} onChange={(e) => setPick(e.target.value)}>
        <option value="">Add {label}…</option>
        {library.map((item) => (
          <option key={item.id} value={item.id}>
            {describe(item)}
          </option>
        ))}
      </select>
      <button
        onClick={() => {
          const item = library.find((i) => i.id === pick);
          if (item) onPick(item);
          setPick('');
        }}
        disabled={!pick}
        aria-label={`Add ${label}`}
      >
        Add
      </button>
    </div>
  );
}

/** Free-text lists — their content is rulebook material the app doesn't ship. */
function ListField({
  label,
  values,
  editing,
  onChange,
}: {
  label: string;
  values: string[];
  editing: boolean;
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState('');
  if (!editing && values.length === 0) return null;

  return (
    <div className="sheet-list">
      <span className="label-caps">{label}</span>
      <ul className="chip-list">
        {values.map((v, i) => (
          <li key={`${v}-${i}`}>
            <span>{v}</span>
            {editing && (
              <button
                className="ghost icon"
                aria-label={`Remove ${v}`}
                onClick={() => onChange(values.filter((_, j) => j !== i))}
              >
                ✕
              </button>
            )}
          </li>
        ))}
        {values.length === 0 && <li className="empty">None</li>}
      </ul>
      {editing && (
        <AddRow
          label={`${label.toLowerCase()} entry`}
          value={draft}
          placeholder={`Add to ${label.toLowerCase()}`}
          onChange={setDraft}
          onAdd={() => {
            if (!draft.trim()) return;
            onChange([...values, draft.trim()]);
            setDraft('');
          }}
        />
      )}
    </div>
  );
}

/** A rule copied onto the hero at creation, folded to its name. */
function LoreNote({ kicker, rule }: { kicker: string; rule: { name: string; text: string } }) {
  return (
    <details>
      <summary>
        <span className="label-caps">{kicker}</span> {rule.name}
      </summary>
      {rule.text
        .split(/\n\s*\n/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
    </details>
  );
}

function describeArmour(a: Armour): string {
  const parts = [
    a.slot === 'shield' ? `Parry +${a.parry}` : `Protection ${a.slot === 'helm' ? '+' : ''}${a.protection}d`,
    a.protectionBonus ? `+${a.protectionBonus} to Protection rolls` : '',
    `Load ${a.load}`,
    a.notes,
  ];
  return parts.filter(Boolean).join(' · ');
}
